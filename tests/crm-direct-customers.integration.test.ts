import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { createDirectCustomer, importDirectCustomers } from "@/lib/services/crm-direct-customers";
import { captureLead, listCrmCustomers } from "@/lib/services/crm-leads";
import { createBooking } from "@/lib/services/crm-sales";
import { parseCsv } from "@/lib/csv";
import { resetDb } from "./helpers";
import { lead, network } from "./crm-fixtures";

// Customers added straight in (trusted / walk-in buyers) — one at a time or by CSV.

const asha = { name: "Asha Rao", mobile: "98200 11122", email: "asha@x.in", pinCode: "411001", interestedModel: "City" };
const page = { page: 1, limit: 50, search: "", sort: "" };

describe("CSV parsing", () => {
  it("handles quotes, commas and line breaks inside cells, CRLF, a BOM and blank lines", () => {
    const rows = parseCsv('﻿name,address\r\n"Rao, Asha","12 MG Rd\nCamp"\r\n\r\n"Say ""hi""",x\n');
    expect(rows).toEqual([
      { line: 1, cells: ["name", "address"] },
      { line: 2, cells: ["Rao, Asha", "12 MG Rd\nCamp"] },
      { line: 5, cells: ['Say "hi"', "x"] },
    ]);
  });
});

describe("Adding a customer directly", () => {
  beforeEach(resetDb);

  it("a dealer adds one: customer + a hot 'Direct purchase' lead already with the dealership, bookable at once", async () => {
    const net = await network();
    const r = await createDirectCustomer(net.s.ownerA, asha);
    const l = await prisma.lead.findUniqueOrThrow({ where: { id: r.leadId }, include: { customer: true } });
    expect(l).toMatchObject({
      dealerId: net.dealerA.id, acceptanceStatus: "ACCEPTED", status: "INTERESTED", temperature: "HOT",
      source: "Direct purchase", origin: "DEALER", channel: "MANUAL",
    });
    expect(l.customer).toMatchObject({ mobile: "9820011122", email: "asha@x.in", pinCode: "411001" });
    expect((await listCrmCustomers(net.s.ownerA, page)).rows.map((c) => c.id)).toContain(r.customerId);
    expect((await listCrmCustomers(net.s.ownerB, page)).rows).toHaveLength(0); // another dealership can't see them
    await expect(createBooking(net.s.ownerA, { customerId: r.customerId, leadId: r.leadId, model: "City", amount: 90000 })).resolves.toBeTruthy();
  });

  it("a salesperson's direct customer is theirs; central must pick the dealership and keeps the credit", async () => {
    const net = await network();
    const mine = await createDirectCustomer(net.s.execA, asha);
    expect((await prisma.lead.findUniqueOrThrow({ where: { id: mine.leadId } })).salespersonId).toBe(net.execA.id);
    await expect(createDirectCustomer(net.s.central, { ...asha, mobile: "9820011133" })).rejects.toMatchObject({ status: 422 });
    const c = await createDirectCustomer(net.s.central, { ...asha, mobile: "9820011133", dealerId: net.dealerB.id });
    expect(await prisma.lead.findUniqueOrThrow({ where: { id: c.leadId } })).toMatchObject({ dealerId: net.dealerB.id, origin: "CENTRAL" });
  });

  it("never duplicates a customer — by mobile or alternate mobile — and requires full details", async () => {
    const net = await network();
    await captureLead(lead({ mobile: "9820011122", altMobile: "9820099999" }), { scope: null, createdBy: "Web" });
    await expect(createDirectCustomer(net.s.ownerA, asha)).rejects.toMatchObject({ status: 409, message: expect.stringContaining("Already a customer") });
    await expect(createDirectCustomer(net.s.ownerA, { ...asha, mobile: "9820099999" })).rejects.toMatchObject({ status: 409 });
    await expect(createDirectCustomer(net.s.ownerA, { ...asha, mobile: "9820011144", email: "" })).rejects.toThrow();
    await expect(createDirectCustomer(net.s.ownerA, { ...asha, mobile: "9820011144", pinCode: "41" })).rejects.toThrow();
    expect(await prisma.crmCustomer.count()).toBe(1);
  });

  it("an inactive dealership can't be picked", async () => {
    const net = await network();
    await prisma.dealer.update({ where: { id: net.dealerB.id }, data: { disabled: true } });
    await expect(createDirectCustomer(net.s.central, { ...asha, dealerId: net.dealerB.id })).rejects.toMatchObject({ status: 422 });
  });
});

describe("CSV import of customers", () => {
  beforeEach(resetDb);

  const csv = [
    "Name,Phone Number,Email ID,PIN Code,City,Consent",
    "Asha Rao,98200 11122,asha@x.in,411001,Pune,yes",
    "No Email,9820011123,,411001,Pune,",
    "Bad Pin,9820011124,b@x.in,4110,Pune,",
    "Repeat,+91 98200 11122,r@x.in,411001,Pune,",
    "Existing,9000000077,e@x.in,411001,Pune,",
    '"Rao, Vikram",9820011125,v@x.in,411001,"Pune, MH",no',
  ].join("\n");

  it("checks every row first (nothing saved), then adds only the valid ones and reports the rest", async () => {
    const net = await network();
    await captureLead(lead({ mobile: "9000000077" }), { scope: null, createdBy: "Web" });
    const before = await prisma.crmCustomer.count();

    const check = await importDirectCustomers(net.s.ownerA, { csv, dryRun: true });
    expect(check).toMatchObject({ ready: 2, added: 0, errors: 4 });
    expect(await prisma.crmCustomer.count()).toBe(before);
    const reason = (line: number) => check.rows.find((r) => r.line === line)?.reason;
    expect(reason(3)).toContain("Email is required");
    expect(reason(4)).toContain("6-digit PIN");
    expect(reason(5)).toContain("Same mobile as line 2");
    expect(reason(6)).toContain("Already a customer");

    const done = await importDirectCustomers(net.s.ownerA, { csv, dryRun: false });
    expect(done).toMatchObject({ added: 2, errors: 4 });
    const vikram = await prisma.crmCustomer.findFirstOrThrow({ where: { mobile: "9820011125" } });
    expect(vikram).toMatchObject({ name: "Rao, Vikram", city: "Pune, MH", consent: false });
    expect((await prisma.crmCustomer.findFirstOrThrow({ where: { mobile: "9820011122" } })).consent).toBe(true);
    // Importing the same file again adds nobody.
    expect(await importDirectCustomers(net.s.ownerA, { csv, dryRun: false })).toMatchObject({ added: 0 });
  });

  it("names missing columns instead of failing every row", async () => {
    const net = await network();
    const r = await importDirectCustomers(net.s.ownerA, { csv: "name,mobile\nA,9820011122", dryRun: true });
    expect(r.missingColumns).toEqual(["email", "pin_code"]);
  });

  it("central: rows go to their dealer_code, or the file's dealership; unknown codes are flagged", async () => {
    const net = await network();
    const file = [
      "name,mobile,email,pin_code,dealer_code",
      "One,9820011131,o@x.in,411001,DLR-B",
      "Two,9820011132,t@x.in,411001,",
      "Three,9820011133,th@x.in,411001,NOPE",
    ].join("\n");
    const noDefault = await importDirectCustomers(net.s.central, { csv: file, dryRun: true });
    expect(noDefault.rows.map((r) => r.status)).toEqual(["ready", "error", "error"]);
    const r = await importDirectCustomers(net.s.central, { csv: file, dryRun: false, dealerId: net.dealerA.id });
    expect(r).toMatchObject({ added: 2, errors: 1 });
    const dealerOf = async (m: string) => (await prisma.lead.findFirstOrThrow({ where: { customer: { mobile: m } } })).dealerId;
    expect(await dealerOf("9820011131")).toBe(net.dealerB.id);
    expect(await dealerOf("9820011132")).toBe(net.dealerA.id);
    // A dealer's dealer_code column is ignored — rows always land with their own dealership.
    const own = await importDirectCustomers(net.s.ownerA, { csv: "name,mobile,email,pin_code,dealer_code\nFour,9820011134,f@x.in,411001,DLR-B", dryRun: false });
    expect(own.added).toBe(1);
    expect(await dealerOf("9820011134")).toBe(net.dealerA.id);
  });

  it("refuses an oversized file before touching anything", async () => {
    const net = await network();
    const rows = Array.from({ length: 501 }, (_, i) => `P${i},98${String(20000000 + i)},p${i}@x.in,411001`);
    await expect(importDirectCustomers(net.s.ownerA, { csv: ["name,mobile,email,pin_code", ...rows].join("\n"), dryRun: true }))
      .rejects.toMatchObject({ status: 422 });
  });
});
