import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { HttpError } from "@/lib/api-server";
import { recordAudit } from "@/lib/services/audit-log";
import { notify } from "@/lib/services/crm-notifications";
import { notifyCustomer } from "@/lib/services/crm-comms";
import { OPEN_BOOKING } from "@/lib/crm-rules";
import { assertBooking } from "@/lib/crm-scope";
import { canApproveDiscount, dealerRecordWhere, type CrmScope } from "@/lib/crm-access";
import {
  BOOKING_DOC_LABELS, KYC_DOC_TYPES, STAGE_ORDER, STAGE_LABELS, currentStage, financeError, insuranceError, kycError,
  maskId, pipelineStages, readinessGaps, registrationError, subsidyError, type HandoverChecklist, type PipelineInput,
} from "@/lib/booking-pipeline";
import { paymentSummary } from "@/lib/booking-payments";
import type { PipelineSummary, PipelineUpdate } from "@/modules/crm/fulfilment/schema";

/** KYC is verified by someone above the salesperson (same people who approve discounts). */
/** Who may reopen a completed KYC (dealer owner / manager, Seeka). Completing it is open to anyone on the booking. */
export const canVerifyKyc = canApproveDiscount;

const fail = (msg: string | null) => { if (msg) throw new HttpError(422, msg); };
const dateOrNull = (v?: string | null) => (v ? new Date(v) : null);

async function openBooking(s: CrmScope, id: string) {
  const b = await assertBooking(s, id);
  if (!OPEN_BOOKING.has(b.status))
    throw new HttpError(409, "This booking is closed — its pipeline can't be changed.");
  return b;
}

export async function updatePipeline(s: CrmScope, id: string, v: PipelineUpdate) {
  const b = await openBooking(s, id);
  const gapsBefore = await bookingGaps(id);
  const cur = await prisma.booking.findUniqueOrThrow({
    where: { id },
    select: {
      name: true, kycStatus: true, kycIdMasked: true, handoverChecklist: true, amount: true,
      payments: { where: { voidedAt: null, payer: "FINANCIER" }, select: { id: true } },
      documents: { where: { type: { in: ["KYC_ID", "KYC_ADDRESS"] } }, select: { type: true } },
    },
  });
  const data: Prisma.BookingUpdateInput = {};
  let event: { event: string; message: string; severity?: "INFO" | "SUCCESS" | "WARNING" | "ACTION" } | null = null;

  switch (v.section) {
    case "kyc": {
      fail(kycError(cur.kycStatus, {
        kycStatus: v.kycStatus, idType: v.idType, idNumber: v.idNumber, remarks: v.remarks,
        hasIdDoc: cur.documents.some((d) => d.type === "KYC_ID"),
        hasAddressDoc: cur.documents.some((d) => d.type === "KYC_ADDRESS"),
        hasMaskedId: !!cur.kycIdMasked,
      }, canVerifyKyc(s)));
      data.kycStatus = v.kycStatus as Prisma.BookingUpdateInput["kycStatus"];
      if (v.idType) data.kycIdType = v.idType;
      if (v.idNumber?.trim()) {
        try { data.kycIdMasked = maskId(v.idNumber); } catch (e) { throw new HttpError(422, (e as Error).message); }
      }
      if (v.remarks !== undefined) data.kycRemarks = v.remarks?.trim() || null;
      // "Verified by" now records who completed it (the dealer uploads already-verified documents).
      if (v.kycStatus === "VERIFIED" && cur.kycStatus !== "VERIFIED") {
        data.kycVerifiedBy = s.userName;
        data.kycVerifiedAt = new Date();
        event = { event: "KycCompleted", message: `${cur.name}: buyer KYC complete`, severity: "SUCCESS" };
      }
      if (v.kycStatus === "PENDING" && cur.kycStatus === "VERIFIED") {
        data.kycVerifiedBy = null;
        data.kycVerifiedAt = null;
        event = { event: "KycReopened", message: `${cur.name}: KYC reopened — ${v.remarks?.trim()}`, severity: "WARNING" };
      }
      break;
    }
    case "payment": {
      fail(financeError({
        paymentMode: v.paymentMode, financeStatus: v.financeStatus, financier: v.financier, loanAmount: v.loanAmount,
        remarks: v.remarks, amount: Number(cur.amount), doNumber: v.doNumber,
      }));
      // Moving off finance (e.g. after a rejection) is fine — the audit keeps the
      // loan history — unless the bank's money is still on the ledger.
      if (v.paymentMode !== "FINANCE" && cur.payments.length)
        throw new HttpError(409, "The bank's payment is recorded on this booking — void it before switching off finance.");
      const loan = v.paymentMode === "FINANCE";
      const str = (x?: string | null) => (loan ? x?.trim() || null : null);
      const amt = (x?: number | null) => (loan ? x ?? null : null);
      Object.assign(data, {
        paymentMode: v.paymentMode,
        financeStatus: v.financeStatus,
        financier: str(v.financier),
        financeAppNo: str(v.financeAppNo),
        financeAppliedAt: loan ? dateOrNull(v.financeAppliedAt) : null,
        loanApplied: amt(v.loanApplied),
        loanAmount: amt(v.loanAmount),
        downPayment: amt(v.downPayment),
        tenureMonths: loan ? v.tenureMonths ?? null : null,
        emi: amt(v.emi),
        processingFee: amt(v.processingFee),
        doNumber: str(v.doNumber),
        doDate: loan && v.doNumber?.trim() ? dateOrNull(v.doDate) : null,
        financeRef: str(v.financeRef),
        financeRemarks: str(v.remarks),
        balanceDueAt: dateOrNull(v.balanceDueAt),
      });
      if (v.financeStatus === "REJECTED")
        event = { event: "FinanceRejected", message: `${cur.name}: loan rejected by ${v.financier?.trim()}`, severity: "WARNING" };
      break;
    }
    case "insurance": {
      fail(insuranceError(v));
      Object.assign(data, {
        insuranceStatus: v.insuranceStatus,
        insurer: v.insurer?.trim() || null,
        policyNo: v.policyNo?.trim() || null,
        insurancePremium: v.premium ?? null,
        insuranceValidTill: dateOrNull(v.validTill),
      });
      break;
    }
    case "registration": {
      fail(registrationError(v));
      Object.assign(data, {
        registrationStatus: v.registrationStatus,
        rtoApplicationNo: v.rtoApplicationNo?.trim() || null,
        registrationNo: v.registrationNo?.trim().toUpperCase() || null,
        registeredAt: v.registrationStatus === "REGISTERED" ? dateOrNull(v.registeredAt) ?? new Date() : null,
      });
      break;
    }
    case "subsidy": {
      fail(subsidyError(v));
      const off = !v.subsidyApplicable;
      Object.assign(data, {
        subsidyApplicable: v.subsidyApplicable,
        subsidyStatus: v.subsidyStatus,
        subsidyScheme: off ? null : v.subsidyScheme?.trim() || null,
        subsidyAmount: off ? null : v.subsidyAmount ?? null,
        subsidyRef: off ? null : v.subsidyRef?.trim() || null,
      });
      break;
    }
    case "handover": {
      const prev = (cur.handoverChecklist ?? {}) as HandoverChecklist;
      data.handoverChecklist = { ...prev, ...v.checklist };
      break;
    }
  }

  await prisma.booking.update({ where: { id }, data });
  await recordAudit(prisma, {
    entity: "Booking", entityId: id, action: `PIPELINE_${v.section.toUpperCase()}`, actor: s.userName,
    detail: { ...v, ...(v.section === "kyc" ? { idNumber: undefined } : {}) },
  });
  if (event) await notify({ ...event, entityType: "Booking", entityId: id, dealerId: b.dealerId, central: !b.dealerId });
  await customerEvents(id, v, gapsBefore);
}

async function bookingGaps(id: string) {
  const r = await prisma.booking.findUniqueOrThrow({ where: { id }, select: pipelineSelect });
  return readinessGaps(toPipelineInput(r));
}

/** Tell the customer when their loan is approved or the vehicle becomes ready for handover. */
async function customerEvents(id: string, v: PipelineUpdate, gapsBefore: string[]) {
  const b = await prisma.booking.findUniqueOrThrow({
    where: { id }, select: { name: true, model: true, customerId: true, leadId: true, dealerId: true, financier: true },
  });
  const data = { model: b.model, ref: b.name };
  if (v.section === "payment" && v.financeStatus === "APPROVED")
    await notifyCustomer("LOAN_APPROVED", { customerId: b.customerId, leadId: b.leadId, bookingId: id, dedupeKey: id, data: { ...data, financier: b.financier ?? "the bank" } });
  if (gapsBefore.length > 0 && (await bookingGaps(id)).length === 0) {
    await notifyCustomer("READY_FOR_HANDOVER", { customerId: b.customerId, leadId: b.leadId, bookingId: id, dedupeKey: id, data });
    await notify({ event: "ReadyForHandover", entityType: "Booking", entityId: id, dealerId: b.dealerId, central: !b.dealerId, severity: "SUCCESS", message: `${b.name}: every step is done — ready for handover` });
  }
}

export async function addBookingDocument(s: CrmScope, id: string, v: { type: string; name: string; url: string }) {
  await openBooking(s, id);
  await prisma.bookingDocument.create({
    data: { bookingId: id, type: v.type, name: v.name.trim() || BOOKING_DOC_LABELS[v.type], url: v.url, uploadedBy: s.userName },
  });
  await recordAudit(prisma, { entity: "Booking", entityId: id, action: "DOCUMENT_ADDED", actor: s.userName, detail: { type: v.type, name: v.name } });
}

export async function removeBookingDocument(s: CrmScope, id: string, docId: string) {
  await openBooking(s, id);
  // A completed KYC's documents are locked — reopen the KYC to change them.
  const doc = await prisma.bookingDocument.findFirst({ where: { id: docId, bookingId: id }, select: { type: true, booking: { select: { kycStatus: true } } } });
  if (doc && doc.booking.kycStatus === "VERIFIED" && (KYC_DOC_TYPES as readonly string[]).includes(doc.type))
    throw new HttpError(409, "KYC is complete, so its documents are locked. Reopen the KYC to change them.");
  const r = await prisma.bookingDocument.deleteMany({ where: { id: docId, bookingId: id } });
  if (r.count === 0) throw new HttpError(404, "Document not found");
  await recordAudit(prisma, { entity: "Booking", entityId: id, action: "DOCUMENT_REMOVED", actor: s.userName, detail: { docId } });
}

// ── pipeline input + dashboard ──────────────────────────────────────────────
export const pipelineSelect = {
  status: true, paymentStatus: true, kycStatus: true, paymentMode: true, financeStatus: true,
  insuranceStatus: true, registrationStatus: true, handoverChecklist: true, doNumber: true, paymentOverrideAt: true,
  vehicle: {
    select: {
      vin: true, status: true, deliveredAt: true,
      pdis: { orderBy: { createdAt: "desc" as const }, take: 1, select: { status: true } },
    },
  },
} satisfies Prisma.BookingSelect;

type PipelineRow = Prisma.BookingGetPayload<{ select: typeof pipelineSelect }>;

export function toPipelineInput(b: PipelineRow): PipelineInput {
  const v = b.vehicle;
  return {
    status: b.status, paymentStatus: b.paymentStatus, kycStatus: b.kycStatus, paymentMode: b.paymentMode,
    financeStatus: b.financeStatus, insuranceStatus: b.insuranceStatus, registrationStatus: b.registrationStatus,
    hasVehicle: !!v, vin: v?.vin ?? null,
    // A DMS PDI record wins; otherwise the vehicle's own stage tells us the
    // quick PDI (vehicle page) passed.
    pdiStatus: v?.pdis[0]?.status ?? (v && ["PDI_DONE", "DELIVERED"].includes(v.status) ? "PASSED" : null),
    delivered: !!v?.deliveredAt || v?.status === "DELIVERED",
    checklist: (b.handoverChecklist ?? null) as HandoverChecklist | null,
    doNumber: b.doNumber,
    paymentOverride: !!b.paymentOverrideAt,
  };
}

export async function bookingPipelineSummary(
  s: CrmScope,
  filter: { dealerId?: string | null; status?: string; /** "PENDING" = live bookings with a recorded balance */ balance?: string | null } = {},
): Promise<PipelineSummary> {
  const and: Prisma.BookingWhereInput[] = [dealerRecordWhere(s) as Prisma.BookingWhereInput];
  if (filter.dealerId) and.push({ dealerId: filter.dealerId });
  const rows = await prisma.booking.findMany({
    where: { AND: and },
    orderBy: { createdAt: "desc" },
    take: 2000,
    select: {
      ...pipelineSelect, id: true, name: true, model: true, variant: true, amount: true, expectedDeliveryAt: true,
      subsidyApplicable: true, subsidyStatus: true, subsidyAmount: true, loanAmount: true,
      payments: { where: { voidedAt: null }, select: { payer: true, kind: true, amount: true } },
      customer: { select: { id: true, name: true } }, dealer: { select: { name: true } },
    },
  });

  const live = rows.filter((r) => r.status !== "CANCELLED");
  const stageCount = new Map<string, number>(STAGE_ORDER.map((k) => [k, 0]));
  const out: PipelineSummary["rows"] = [];
  let confirmed = 0, inProgress = 0, ready = 0, delivered = 0, balancePending = 0, amountDue = 0;
  for (const r of rows) {
    const stages = pipelineStages(toPipelineInput(r));
    // Recorded payments only — information next to the hand-picked status.
    const pay = paymentSummary({
      amount: Number(r.amount), paymentMode: r.paymentMode, financeStatus: r.financeStatus,
      loanAmount: r.loanAmount == null ? null : Number(r.loanAmount), payments: r.payments,
    });
    if (r.status !== "CANCELLED" && pay.balance > 0) { balancePending++; amountDue += pay.balance; }
    if (r.status !== "CANCELLED") {
      for (const st of stages) if (st.state === "done") stageCount.set(st.key, (stageCount.get(st.key) ?? 0) + 1);
      const isDelivered = stages[7].state === "done";
      if (stages[0].state === "done") confirmed++;
      if (isDelivered) delivered++;
      else if (stages[6].state === "done") ready++;
      else if (stages[0].state === "done") inProgress++;
    }
    const cs = currentStage(stages);
    const atEnd = stages[7].state === "done";
    out.push({
      id: r.id, name: r.name, customer: r.customer.name, customerId: r.customer.id, model: r.model, variant: r.variant, dealer: r.dealer?.name ?? null,
      amount: Number(r.amount), expectedDeliveryAt: r.expectedDeliveryAt?.toISOString() ?? null, status: r.status,
      stage: r.status === "CANCELLED" ? "Cancelled" : atEnd ? STAGE_LABELS.DELIVERED : cs.label,
      stageState: r.status === "CANCELLED" ? "na" : atEnd ? "done" : cs.state,
      doneStages: r.status === "CANCELLED" ? [] : stages.filter((st) => st.state === "done").map((st) => st.key),
      paymentStatus: r.paymentStatus,
      paid: pay.received, balance: pay.balance, dueCustomer: pay.dueCustomer, dueBank: pay.dueBank,
    });
  }
  let filtered = filter.status && filter.status !== "all" ? out.filter((r) => r.status === filter.status) : out;
  if (filter.balance === "PENDING") filtered = filtered.filter((r) => r.status !== "CANCELLED" && r.balance > 0);

  const eligible = live.filter((r) => r.subsidyApplicable);
  const sum = (xs: typeof live) => xs.reduce((t, r) => t + Number(r.subsidyAmount ?? 0), 0);
  const approved = eligible.filter((r) => r.subsidyStatus === "APPROVED" || r.subsidyStatus === "DISBURSED");
  const disbursed = eligible.filter((r) => r.subsidyStatus === "DISBURSED");
  return {
    kpis: { total: live.length, confirmed, inProgress, readyForDelivery: ready, delivered, balancePending, amountDue: Math.round(amountDue * 100) / 100 },
    stages: STAGE_ORDER.map((k) => ({ key: k, label: STAGE_LABELS[k], count: stageCount.get(k) ?? 0 })),
    kyc: {
      verified: live.filter((r) => r.kycStatus === "VERIFIED").length,
      submitted: live.filter((r) => r.kycStatus === "SUBMITTED").length,
      rejected: live.filter((r) => r.kycStatus === "REJECTED").length,
      pending: live.filter((r) => r.kycStatus === "PENDING").length,
    },
    subsidy: {
      eligible: eligible.length,
      approvedAmount: sum(approved),
      pending: eligible.filter((r) => r.subsidyStatus === "PENDING").length,
      disbursedAmount: sum(disbursed),
      avgPerBooking: approved.length ? Math.round(sum(approved) / approved.length) : 0,
    },
    rows: filtered,
  };
}
