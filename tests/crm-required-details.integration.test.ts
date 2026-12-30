import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { captureLead } from "@/lib/services/crm-leads";
import { createBooking } from "@/lib/services/crm-sales";
import { updateCrmCustomer } from "@/lib/services/crm-comms";
import { missingCustomerDetails } from "@/lib/crm-rules";
import { manualLeadSchema } from "@/modules/crm/leads/schema";
import { resetDb } from "./helpers";
import { lead, network } from "./crm-fixtures";

// Contact details needed for delivery and warranty: required when staff type a
// lead in; a website / ad lead may arrive without them but can't be booked
// until they're filled in.

describe("Required customer details", () => {
  beforeEach(resetDb);

  it("staff capture needs name, a 10-digit mobile, a valid email and a 6-digit PIN", () => {
    const ok = { name: "Asha", mobile: "+91 98200 11122", email: "asha@x.in", pinCode: "411001", source: "Walk-in" };
    expect(manualLeadSchema.safeParse(ok).success).toBe(true);
    const errors = (v: Record<string, unknown>) =>
      [...new Set(manualLeadSchema.safeParse({ ...ok, ...v }).error?.issues.map((i) => i.path[0]))];
    expect(errors({ email: "" })).toEqual(["email"]);
    expect(errors({ email: "asha@" })).toEqual(["email"]);
    expect(errors({ mobile: "98200" })).toEqual(["mobile"]);
    expect(errors({ pinCode: "4110" })).toEqual(["pinCode"]);
    expect(errors({ name: " " })).toEqual(["name"]);
  });

  it("lists exactly what's missing", () => {
    expect(missingCustomerDetails({ name: "A", mobile: "9820011122", email: "a@x.in", pinCode: "411001" })).toEqual([]);
    expect(missingCustomerDetails({ name: "A", mobile: "98200", email: null, pinCode: "" })).toEqual(["mobile number", "email", "PIN code"]);
  });

  it("a lead without email / PIN (e.g. from an ad) can't be booked until the details are added", async () => {
    const net = await network();
    const r = await captureLead(lead({ email: null, pinCode: null }), { scope: net.s.ownerA, createdBy: "Owner A" });
    const customerId = (await prisma.lead.findUniqueOrThrow({ where: { id: r.id } })).customerId;
    const book = () => createBooking(net.s.ownerA, { customerId, leadId: r.id, model: "City", amount: 90000 });
    await expect(book()).rejects.toMatchObject({ status: 422, message: expect.stringContaining("email, PIN code") });
    expect(await prisma.booking.count()).toBe(0);
    await updateCrmCustomer(net.s.ownerA, customerId, { email: "ravi@x.in", pinCode: "411001" });
    await expect(book()).resolves.toMatchObject({ name: expect.stringMatching(/^BKG-/) });
  });
});
