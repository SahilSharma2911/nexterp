import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { captureLead, respondToAssignment, setSalesperson } from "@/lib/services/crm-leads";
import { createBooking, updateBooking } from "@/lib/services/crm-sales";
import { bookingFulfilment, linkBookingVehicle } from "@/lib/services/crm-fulfilment";
import {
  addBookingDocument, bookingPipelineSummary, removeBookingDocument, updatePipeline,
} from "@/lib/services/crm-booking-pipeline";
import { HANDOVER_ITEMS } from "@/lib/booking-pipeline";
import { setPaymentStatus } from "@/lib/services/crm-booking-payments";
import { deliverVehicle, recordPdi } from "@/lib/services/vehicle-lifecycle";
import { resetDb, makeVehicle } from "./helpers";
import { lead, network } from "./crm-fixtures";

// Booking → delivery pipeline: KYC, finance, insurance, registration, subsidy,
// handover checklist, documents, scoping and the dashboard summary.

const ctx = { scope: null, createdBy: "tester" };
const allTicked = Object.fromEntries(HANDOVER_ITEMS.map((i) => [i.key, true]));

async function confirmedBooking() {
  const net = await network();
  const r = await captureLead(lead(), ctx);
  await respondToAssignment(net.s.ownerA, r.id, { accept: true });
  await setSalesperson(net.s.ownerA, r.id, net.execA.id);
  const l = await prisma.lead.findUniqueOrThrow({ where: { id: r.id } });
  const b = await createBooking(net.s.execA, { customerId: l.customerId, leadId: r.id, model: "City", amount: 5000 });
  await updateBooking(net.s.execA, b.id, { paymentStatus: "Token received", status: "CONFIRMED" });
  return { net, bookingId: b.id, leadId: r.id };
}
const stage = async (s: Parameters<typeof bookingFulfilment>[0], id: string, key: string) =>
  (await bookingFulfilment(s, id)).stages.find((x) => x.key === key)!.state;

describe("CRM — booking to delivery pipeline", () => {
  beforeEach(resetDb);

  it("KYC: the dealer uploads verified ID + address proof and marks it complete; documents then lock", async () => {
    const { net, bookingId } = await confirmedBooking();
    const done = { section: "kyc" as const, kycStatus: "VERIFIED", idType: "AADHAAR", idNumber: "1234 5678 9012" };
    await expect(updatePipeline(net.s.execA, bookingId, done)).rejects.toThrow(/ID proof/);
    await addBookingDocument(net.s.execA, bookingId, { type: "KYC_ID", name: "aadhaar.pdf", url: "/uploads/a.pdf" });
    await expect(updatePipeline(net.s.execA, bookingId, done)).rejects.toThrow(/address proof/);
    await addBookingDocument(net.s.execA, bookingId, { type: "KYC_ADDRESS", name: "bill.pdf", url: "/uploads/b.pdf" });
    await updatePipeline(net.s.execA, bookingId, done); // a salesperson completes it — no verification step
    const b = await prisma.booking.findUniqueOrThrow({ where: { id: bookingId }, include: { documents: true } });
    expect(b).toMatchObject({ kycStatus: "VERIFIED", kycIdMasked: "XXXX9012", kycVerifiedBy: "Exec A" });
    expect(JSON.stringify(b)).not.toContain("123456789012");
    const audit = await prisma.auditLog.findMany({ where: { entityId: bookingId } });
    expect(JSON.stringify(audit)).not.toContain("5678");
    expect(await stage(net.s.execA, bookingId, "KYC")).toBe("done");

    // Locked: KYC documents can't be removed while complete (other documents can).
    const idDoc = b.documents.find((d) => d.type === "KYC_ID")!;
    await expect(removeBookingDocument(net.s.execA, bookingId, idDoc.id)).rejects.toThrow(/locked/);
    // Only the owner reopens, with a reason; then documents can change again.
    await expect(updatePipeline(net.s.execA, bookingId, { section: "kyc", kycStatus: "PENDING", remarks: "x" })).rejects.toThrow(/owner/);
    await expect(updatePipeline(net.s.ownerA, bookingId, { section: "kyc", kycStatus: "PENDING" })).rejects.toThrow(/reason/);
    await updatePipeline(net.s.ownerA, bookingId, { section: "kyc", kycStatus: "PENDING", remarks: "Wrong address proof" });
    expect(await stage(net.s.execA, bookingId, "KYC")).toBe("pending");
    await removeBookingDocument(net.s.execA, bookingId, idDoc.id);
    expect(await prisma.notification.count({ where: { event: "KycReopened", entityId: bookingId } })).toBeGreaterThan(0);
  });

  it("payment & finance: loan flow, rejection blocks, switching to cash / online clears loan fields", async () => {
    const { net, bookingId } = await confirmedBooking();
    const s = net.s.execA;
    // Every booking goes through it now — a cash booking is pending until marked Fully paid.
    expect(await stage(s, bookingId, "FINANCE")).toBe("pending");
    await expect(updatePipeline(s, bookingId, { section: "payment", paymentMode: "FINANCE", financeStatus: "APPLIED" })).rejects.toThrow(/financier/);
    await updatePipeline(s, bookingId, { section: "payment", paymentMode: "FINANCE", financeStatus: "APPLIED", financier: "HDFC Bank", financeAppNo: "APP-1", loanApplied: 4500 });
    expect(await stage(s, bookingId, "FINANCE")).toBe("pending");
    await updatePipeline(s, bookingId, { section: "payment", paymentMode: "FINANCE", financeStatus: "REJECTED", financier: "HDFC Bank", remarks: "Low CIBIL" });
    expect(await stage(s, bookingId, "FINANCE")).toBe("blocked");
    expect(await prisma.notification.count({ where: { event: "FinanceRejected" } })).toBeGreaterThan(0);
    // Re-apply with another financier; the sanction can't exceed the price (5000); a DO only after approval.
    await expect(updatePipeline(s, bookingId, { section: "payment", paymentMode: "FINANCE", financeStatus: "APPROVED", financier: "Bajaj Finance", loanAmount: 9000 })).rejects.toThrow(/more than the booking amount/);
    await expect(updatePipeline(s, bookingId, { section: "payment", paymentMode: "FINANCE", financeStatus: "UNDER_REVIEW", financier: "Bajaj Finance", doNumber: "DO-1" })).rejects.toThrow(/Delivery Order/);
    await updatePipeline(s, bookingId, {
      section: "payment", paymentMode: "FINANCE", financeStatus: "APPROVED", financier: "Bajaj Finance", loanApplied: 4500, loanAmount: 4000,
      downPayment: 1000, tenureMonths: 24, emi: 190, processingFee: 99, financeAppNo: "BAJ-7", financeAppliedAt: "2026-12-20",
    });
    expect(await stage(s, bookingId, "FINANCE")).toBe("pending"); // still "Token received", no DO
    await updatePipeline(s, bookingId, {
      section: "payment", paymentMode: "FINANCE", financeStatus: "APPROVED", financier: "Bajaj Finance", loanAmount: 4000,
      doNumber: "DO-55", doDate: "2026-12-28", balanceDueAt: "2027-01-05",
    });
    expect(await stage(s, bookingId, "FINANCE")).toBe("pending");
    await setPaymentStatus(s, bookingId, "Fully paid");
    expect(await stage(s, bookingId, "FINANCE")).toBe("done");
    let b = await prisma.booking.findUniqueOrThrow({ where: { id: bookingId } });
    expect(b).toMatchObject({ doNumber: "DO-55", financier: "Bajaj Finance" });
    expect(b.balanceDueAt?.toISOString().slice(0, 10)).toBe("2027-01-05");
    // Switching to online is allowed (the audit keeps the loan history) and clears the loan fields.
    await updatePipeline(s, bookingId, { section: "payment", paymentMode: "ONLINE", financeStatus: "NOT_REQUIRED", financier: "x" });
    b = await prisma.booking.findUniqueOrThrow({ where: { id: bookingId } });
    expect([b.paymentMode, b.financier, b.loanAmount, b.downPayment, b.doNumber, b.tenureMonths]).toEqual(["ONLINE", null, null, null, null, null]);
    expect(await prisma.auditLog.count({ where: { entityId: bookingId, action: "PIPELINE_PAYMENT" } })).toBe(5);
  });

  it("full journey: every step done → ready for handover → ERP delivery → delivered", async () => {
    const { net, bookingId } = await confirmedBooking();
    const s = net.s.execA;
    await addBookingDocument(s, bookingId, { type: "KYC_ID", name: "pan.pdf", url: "/uploads/p.pdf" });
    await addBookingDocument(s, bookingId, { type: "KYC_ADDRESS", name: "bill.pdf", url: "/uploads/b.pdf" });
    await updatePipeline(s, bookingId, { section: "kyc", kycStatus: "VERIFIED", idType: "PAN", idNumber: "ABCDE1234F" });
    await updatePipeline(s, bookingId, { section: "insurance", insuranceStatus: "ISSUED", insurer: "ICICI Lombard", policyNo: "POL-1", premium: 4200 });
    await updatePipeline(s, bookingId, { section: "registration", registrationStatus: "APPLIED", rtoApplicationNo: "RTO-77" });
    await updatePipeline(s, bookingId, { section: "subsidy", subsidyApplicable: true, subsidyStatus: "APPROVED", subsidyScheme: "PM E-DRIVE", subsidyAmount: 5000 });

    let f = await bookingFulfilment(s, bookingId);
    expect(f.pipeline.gaps).toEqual(["payment", "vehicle", "handover checklist"]);
    await setPaymentStatus(s, bookingId, "Fully paid");
    f = await bookingFulfilment(s, bookingId);
    expect(f.pipeline.gaps).toEqual(["vehicle", "handover checklist"]);
    const v = await makeVehicle("VIN-PIPE-1", { model: "City", dealerId: net.dealerA.id, status: "AT_DEALER" });
    await linkBookingVehicle(s, bookingId, v.id);
    expect((await bookingFulfilment(s, bookingId)).pipeline.gaps).toEqual(["PDI", "handover checklist"]);
    await recordPdi(v.id, { inspector: "QA", items: [{ label: "Brakes", ok: false }] });
    expect(await stage(s, bookingId, "PDI")).toBe("pending");
    await recordPdi(v.id, { inspector: "QA", items: [{ label: "Brakes", ok: true }] });
    expect(await stage(s, bookingId, "PDI")).toBe("done");
    await updatePipeline(s, bookingId, { section: "handover", checklist: { keys: true } });
    f = await bookingFulfilment(s, bookingId);
    expect(f.pipeline.handoverChecklist.keys).toBe(true);
    // partial checklist merges, never wipes earlier ticks
    await updatePipeline(s, bookingId, { section: "handover", checklist: { charger: true } });
    f = await bookingFulfilment(s, bookingId);
    expect(f.pipeline.handoverChecklist).toMatchObject({ keys: true, charger: true });
    await updatePipeline(s, bookingId, { section: "handover", checklist: allTicked });
    f = await bookingFulfilment(s, bookingId);
    expect(f.pipeline.gaps).toEqual([]);
    expect(f.stages.find((x) => x.key === "READY")!.state).toBe("done");
    expect((await bookingPipelineSummary(net.s.central)).kpis.readyForDelivery).toBe(1);

    await deliverVehicle(v.id, { customerName: "Ravi Kumar" });
    f = await bookingFulfilment(s, bookingId);
    expect(f.stages.find((x) => x.key === "DELIVERED")!.state).toBe("done");
    expect(f.stages.find((x) => x.key === "READY")!.state).toBe("done");
    // a delivered (completed) booking is read-only
    expect(f.editable).toBe(false);
    await expect(updatePipeline(s, bookingId, { section: "insurance", insuranceStatus: "PENDING" })).rejects.toThrow(/closed/);
  });

  it("validation: insurance, registration and subsidy need their numbers", async () => {
    const { net, bookingId } = await confirmedBooking();
    const s = net.s.execA;
    await expect(updatePipeline(s, bookingId, { section: "insurance", insuranceStatus: "ISSUED", insurer: "ICICI" })).rejects.toThrow(/policy/);
    await expect(updatePipeline(s, bookingId, { section: "registration", registrationStatus: "REGISTERED" })).rejects.toThrow(/registration number/);
    await updatePipeline(s, bookingId, { section: "registration", registrationStatus: "REGISTERED", registrationNo: "mh12ab1234" });
    const b = await prisma.booking.findUniqueOrThrow({ where: { id: bookingId } });
    expect(b.registrationNo).toBe("MH12AB1234");
    expect(b.registeredAt).not.toBeNull();
    await expect(updatePipeline(s, bookingId, { section: "subsidy", subsidyApplicable: true, subsidyStatus: "APPROVED", subsidyScheme: "S" })).rejects.toThrow(/amount/);
  });

  it("scoping: another dealer can't see or change the booking pipeline", async () => {
    const { net, bookingId } = await confirmedBooking();
    await expect(updatePipeline(net.s.ownerB, bookingId, { section: "insurance", insuranceStatus: "PENDING" })).rejects.toThrow(/not found/i);
    await expect(addBookingDocument(net.s.ownerB, bookingId, { type: "RC", name: "x", url: "/u" })).rejects.toThrow(/not found/i);
    await expect(bookingFulfilment(net.s.ownerB, bookingId)).rejects.toThrow(/not found/i);
    expect((await bookingPipelineSummary(net.s.ownerB)).rows).toHaveLength(0);
  });

  it("documents: add and remove; cancelled booking is read-only", async () => {
    const { net, bookingId } = await confirmedBooking();
    await addBookingDocument(net.s.execA, bookingId, { type: "INSURANCE_POLICY", name: "policy.pdf", url: "/uploads/pol.pdf" });
    let f = await bookingFulfilment(net.s.execA, bookingId);
    expect(f.documents).toHaveLength(1);
    await removeBookingDocument(net.s.execA, bookingId, f.documents[0].id);
    f = await bookingFulfilment(net.s.execA, bookingId);
    expect(f.documents).toHaveLength(0);
    await expect(removeBookingDocument(net.s.execA, bookingId, "00000000-0000-0000-0000-000000000000")).rejects.toThrow(/not found/i);
    await updateBooking(net.s.ownerA, bookingId, { status: "CANCELLED", reason: "Customer withdrew" });
    await expect(addBookingDocument(net.s.execA, bookingId, { type: "RC", name: "x", url: "/u" })).rejects.toThrow(/closed/);
    f = await bookingFulfilment(net.s.execA, bookingId);
    expect(f.stages.every((x) => x.state === "na")).toBe(true);
  });

  it("dashboard summary: KPIs, stage counts, KYC and subsidy roll-ups", async () => {
    const { net, bookingId } = await confirmedBooking();
    await updatePipeline(net.s.execA, bookingId, { section: "insurance", insuranceStatus: "ISSUED", insurer: "ICICI", policyNo: "P-9" });
    await updatePipeline(net.s.execA, bookingId, { section: "subsidy", subsidyApplicable: true, subsidyStatus: "DISBURSED", subsidyScheme: "PM E-DRIVE", subsidyAmount: 5000 });
    const sum = await bookingPipelineSummary(net.s.central);
    expect(sum.kpis).toMatchObject({ total: 1, confirmed: 1, inProgress: 1, readyForDelivery: 0, delivered: 0 });
    expect(sum.stages.find((s) => s.key === "INSURANCE")!.count).toBe(1);
    expect(sum.stages.find((s) => s.key === "KYC")!.count).toBe(0);
    expect(sum.kyc).toEqual({ verified: 0, submitted: 0, rejected: 0, pending: 1 });
    expect(sum.subsidy).toMatchObject({ eligible: 1, approvedAmount: 5000, disbursedAmount: 5000, avgPerBooking: 5000 });
    expect(sum.rows[0]).toMatchObject({ stage: "KYC complete", stageState: "pending" });
    // the sales exec sees their own booking; status filter narrows rows
    expect((await bookingPipelineSummary(net.s.execA)).rows).toHaveLength(1);
    expect((await bookingPipelineSummary(net.s.central, { status: "CANCELLED" })).rows).toHaveLength(0);
  });
});
