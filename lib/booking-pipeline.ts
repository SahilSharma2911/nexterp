// Booking → delivery pipeline rules (pure — no DB). One booking moves through
// eight stages: confirmed → KYC → payment & finance → insurance → registration → PDI →
// ready for handover → delivered. CRM records each step; the ERP still owns
// the vehicle, the PDI and the actual delivery.
import { pdiState } from "@/lib/crm-rules";
import { paymentStepDone } from "@/lib/booking-payments";

export type StageState = "done" | "pending" | "na" | "blocked";
export type PipelineStage = { key: StageKey; label: string; state: StageState; note?: string };
export type StageKey =
  | "CONFIRMED" | "KYC" | "FINANCE" | "INSURANCE" | "REGISTRATION" | "PDI" | "READY" | "DELIVERED";

export const STAGE_LABELS: Record<StageKey, string> = {
  CONFIRMED: "Booking confirmed",
  KYC: "KYC complete",
  // Key kept as FINANCE (URLs, icons, filters) — every booking goes through it now.
  FINANCE: "Payment & finance",
  INSURANCE: "Insurance",
  REGISTRATION: "Registration",
  PDI: "PDI",
  READY: "Ready for handover",
  DELIVERED: "Delivered",
};
export const STAGE_ORDER = Object.keys(STAGE_LABELS) as StageKey[];

export const KYC_STATUSES = ["PENDING", "SUBMITTED", "VERIFIED", "REJECTED"] as const;
// The dealership uploads documents it has already verified and marks the KYC
// complete — there is no separate verification step. (SUBMITTED / REJECTED are
// kept only for bookings from the old submit → verify flow.)
export const KYC_LABELS: Record<string, string> = {
  PENDING: "Not done", SUBMITTED: "Not done", VERIFIED: "Complete", REJECTED: "Not done",
};
/** Documents a complete KYC needs, and the ones that lock once it's complete. */
export const KYC_REQUIRED_DOCS = ["KYC_ID", "KYC_ADDRESS"] as const;
export const KYC_DOC_TYPES = ["KYC_ID", "KYC_ADDRESS", "PHOTO"] as const;
export const KYC_ID_TYPES = ["AADHAAR", "PAN", "DRIVING_LICENCE", "PASSPORT", "VOTER_ID"] as const;
export const KYC_ID_LABELS: Record<string, string> = {
  AADHAAR: "Aadhaar", PAN: "PAN", DRIVING_LICENCE: "Driving licence", PASSPORT: "Passport", VOTER_ID: "Voter ID",
};

export const PAYMENT_MODES = ["CASH", "ONLINE", "FINANCE"] as const;
export const PAYMENT_MODE_LABELS: Record<string, string> = { CASH: "Cash", ONLINE: "Online", FINANCE: "Finance (loan)" };
export const FINANCE_STATUSES = ["NOT_REQUIRED", "APPLIED", "UNDER_REVIEW", "APPROVED", "DISBURSED", "REJECTED"] as const;
export const FINANCE_LABELS: Record<string, string> = {
  NOT_REQUIRED: "Not required", APPLIED: "Applied", UNDER_REVIEW: "Under review",
  APPROVED: "Approved", DISBURSED: "Disbursed", REJECTED: "Rejected",
};
export const INSURANCE_STATUSES = ["PENDING", "ISSUED"] as const;
export const INSURANCE_LABELS: Record<string, string> = { PENDING: "Pending", ISSUED: "Policy issued" };
export const REGISTRATION_STATUSES = ["NOT_STARTED", "APPLIED", "REGISTERED"] as const;
export const REGISTRATION_LABELS: Record<string, string> = {
  NOT_STARTED: "Not started", APPLIED: "Applied at RTO", REGISTERED: "Registered",
};
export const SUBSIDY_STATUSES = ["NOT_APPLICABLE", "PENDING", "APPROVED", "DISBURSED", "REJECTED"] as const;
export const SUBSIDY_LABELS: Record<string, string> = {
  NOT_APPLICABLE: "Not applicable", PENDING: "Pending verification", APPROVED: "Approved",
  DISBURSED: "Disbursed", REJECTED: "Rejected",
};

export const BOOKING_DOC_TYPES = [
  "KYC_ID", "KYC_ADDRESS", "PHOTO", "FINANCE_SANCTION", "INSURANCE_POLICY", "RC", "INVOICE", "SUBSIDY", "OTHER",
] as const;
export const BOOKING_DOC_LABELS: Record<string, string> = {
  KYC_ID: "ID proof", KYC_ADDRESS: "Address proof", PHOTO: "Photograph", FINANCE_SANCTION: "Loan sanction letter",
  INSURANCE_POLICY: "Insurance policy", RC: "Registration certificate", INVOICE: "Invoice",
  SUBSIDY: "Subsidy document", OTHER: "Other",
};

// What the customer receives / is shown at handover.
export const HANDOVER_ITEMS = [
  { key: "keys", label: "Keys handed over" },
  { key: "charger", label: "Charger handed over" },
  { key: "documents", label: "Invoice, insurance & RC copies given" },
  { key: "accessories", label: "Booked accessories fitted" },
  { key: "walkthrough", label: "Vehicle & app walkthrough done" },
  { key: "charging", label: "Charging & battery care explained" },
] as const;
export type HandoverChecklist = Partial<Record<(typeof HANDOVER_ITEMS)[number]["key"], boolean>>;

export function checklistDone(c: HandoverChecklist | null | undefined): number {
  return HANDOVER_ITEMS.filter((i) => c?.[i.key]).length;
}

/** Keep only the last 4 characters of an ID number — the full number is never stored. */
export function maskId(raw: string): string {
  const clean = raw.replace(/[\s-]/g, "");
  if (clean.length < 4) throw new Error("Enter the full ID number");
  return `XXXX${clean.slice(-4).toUpperCase()}`;
}

export type PipelineInput = {
  status: string;
  paymentStatus: string | null;
  kycStatus: string;
  paymentMode: string;
  financeStatus: string;
  insuranceStatus: string;
  registrationStatus: string;
  hasVehicle: boolean;
  vin?: string | null;
  pdiStatus: string | null;
  delivered: boolean;
  checklist: HandoverChecklist | null;
  /** Bank's Delivery Order no. — a finance booking's payment step needs it. */
  doNumber?: string | null;
  /** A manager let the vehicle go with payment pending. */
  paymentOverride?: boolean;
};

const CONFIRMED = new Set(["CONFIRMED", "UNDER_PROCESSING", "COMPLETED"]);
export const isPaid = (p: string | null) => !!p && p !== "Not received" && p !== "Refunded";

/** Payment & finance is done by what staff set by hand (status, loan, DO) — see lib/booking-payments. */
const paymentDone = (b: PipelineInput) => paymentStepDone(b);

function paymentNote(b: PipelineInput): string {
  const mode = b.paymentMode === "FINANCE"
    ? `Loan · ${FINANCE_LABELS[b.financeStatus] ?? b.financeStatus}`
    : PAYMENT_MODE_LABELS[b.paymentMode] ?? "Cash";
  return `${mode} · ${b.paymentStatus || "Not recorded"}`;
}

export function pipelineStages(b: PipelineInput): PipelineStage[] {
  const cancelled = b.status === "CANCELLED";
  const st = (key: StageKey, state: StageState, note?: string): PipelineStage => ({ key, label: STAGE_LABELS[key], state, note });
  if (cancelled) return STAGE_ORDER.map((k) => st(k, "na", k === "CONFIRMED" ? "Booking cancelled" : undefined));

  const confirmed = CONFIRMED.has(b.status);
  const kyc: StageState = b.kycStatus === "VERIFIED" ? "done" : "pending";
  // Never "na": cash, online and loan bookings all go through payment.
  const finance: StageState = paymentDone(b) ? "done"
    : b.paymentMode === "FINANCE" && b.financeStatus === "REJECTED" ? "blocked" : "pending";
  const insurance: StageState = b.insuranceStatus === "ISSUED" ? "done" : "pending";
  const registration: StageState = b.registrationStatus === "REGISTERED" ? "done" : "pending";
  const p = b.hasVehicle ? pdiState(b.pdiStatus) : "na";
  const pdi: StageState = !b.hasVehicle ? "pending" : p === "na" ? "pending" : p;

  const missing = readinessGaps(b);
  const ready: StageState = b.delivered || missing.length === 0 ? "done"
    : [kyc, finance, pdi].includes("blocked") ? "blocked" : "pending";

  return [
    st("CONFIRMED", confirmed ? "done" : "pending", confirmed ? b.paymentStatus ?? undefined : isPaid(b.paymentStatus) ? "Payment received — confirm it" : "Awaiting payment"),
    st("KYC", kyc, KYC_LABELS[b.kycStatus]),
    st("FINANCE", finance, paymentNote(b)),
    st("INSURANCE", insurance, INSURANCE_LABELS[b.insuranceStatus]),
    st("REGISTRATION", registration, REGISTRATION_LABELS[b.registrationStatus]),
    st("PDI", pdi, !b.hasVehicle ? "No vehicle linked" : p === "blocked" ? "PDI failed — re-inspect" : p === "done" ? b.vin ?? undefined : "Awaiting PDI"),
    st("READY", ready, ready === "done" ? undefined : `Pending: ${missing.join(", ")}`),
    st("DELIVERED", b.delivered ? "done" : "pending"),
  ];
}

/** What still blocks handover (empty = ready). Registration may be in progress at handover (temporary registration). */
export function readinessGaps(b: PipelineInput): string[] {
  const gaps: string[] = [];
  if (!CONFIRMED.has(b.status)) gaps.push("booking confirmation");
  if (b.kycStatus !== "VERIFIED") gaps.push("KYC");
  // A manager's delivery override lets the vehicle go with payment pending.
  if (!paymentDone(b) && !b.paymentOverride) gaps.push("payment");
  if (b.insuranceStatus !== "ISSUED") gaps.push("insurance");
  if (b.registrationStatus === "NOT_STARTED") gaps.push("RTO application");
  if (!b.hasVehicle) gaps.push("vehicle");
  else if (pdiState(b.pdiStatus) !== "done") gaps.push("PDI");
  if (checklistDone(b.checklist) < HANDOVER_ITEMS.length) gaps.push("handover checklist");
  return gaps;
}

/** The first stage not yet done — what the booking is waiting on. */
export function currentStage(stages: PipelineStage[]): PipelineStage {
  return stages.find((s) => s.state === "pending" || s.state === "blocked") ?? stages[stages.length - 1];
}

// ── section rules (return an error message, or null when allowed) ──────────
type Num = number | null | undefined;

/**
 * KYC moves two ways only:
 *   → VERIFIED ("complete"): anyone working the booking, once the ID details are
 *     in and the ID proof + address proof are uploaded (already verified by the dealer);
 *   → PENDING ("reopen"): a dealer owner / manager or Seeka, with a reason — to
 *     correct a completed KYC (its documents are locked until then).
 */
export function kycError(
  from: string,
  v: {
    kycStatus: string; idType?: string | null; idNumber?: string | null; remarks?: string | null;
    hasIdDoc: boolean; hasAddressDoc: boolean; hasMaskedId: boolean;
  },
  canReopen: boolean,
): string | null {
  const to = v.kycStatus;
  if (to === from) return null;
  if (to === "VERIFIED") {
    if (!v.idType) return "Pick the ID type.";
    if (!v.idNumber?.trim() && !v.hasMaskedId) return "Enter the ID number.";
    if (!v.hasIdDoc) return "Upload the ID proof first.";
    if (!v.hasAddressDoc) return "Upload the address proof first.";
    return null;
  }
  if (to === "PENDING") {
    if (from !== "VERIFIED") return null;
    if (!canReopen) return "Only the dealer owner / manager or Seeka can reopen a completed KYC.";
    if (!v.remarks?.trim()) return "Give a reason for reopening the KYC.";
    return null;
  }
  return "Upload the verified documents and mark the KYC complete — there's no separate verification step.";
}

export function financeError(v: {
  paymentMode: string; financeStatus: string; financier?: string | null; loanAmount?: Num; remarks?: string | null;
  /** Booking price — a sanctioned loan can't exceed it. */
  amount?: Num; doNumber?: string | null;
}): string | null {
  if (!(PAYMENT_MODES as readonly string[]).includes(v.paymentMode)) return "Pick cash, online or finance.";
  if (!(FINANCE_STATUSES as readonly string[]).includes(v.financeStatus)) return "Pick a valid finance status.";
  if (v.paymentMode !== "FINANCE") return v.financeStatus === "NOT_REQUIRED" ? null : "A cash or online purchase doesn't need finance.";
  if (v.financeStatus === "NOT_REQUIRED") return "Pick the finance application status.";
  if (!v.financier?.trim()) return "Enter the financier / bank.";
  const sanctioned = ["APPROVED", "DISBURSED"].includes(v.financeStatus);
  if (sanctioned && !(Number(v.loanAmount) > 0)) return "Enter the approved loan amount.";
  if (v.loanAmount != null && v.amount != null && Number(v.loanAmount) > Number(v.amount))
    return "The sanctioned loan can't be more than the booking amount.";
  if (v.doNumber?.trim() && !sanctioned) return "A Delivery Order comes after the loan is approved.";
  if (v.financeStatus === "REJECTED" && !v.remarks?.trim()) return "Give the reason the loan was rejected.";
  return null;
}

export function insuranceError(v: { insuranceStatus: string; insurer?: string | null; policyNo?: string | null }): string | null {
  if (!(INSURANCE_STATUSES as readonly string[]).includes(v.insuranceStatus)) return "Pick a valid insurance status.";
  if (v.insuranceStatus === "ISSUED" && (!v.insurer?.trim() || !v.policyNo?.trim())) return "Enter the insurer and policy number.";
  return null;
}

export function registrationError(v: { registrationStatus: string; rtoApplicationNo?: string | null; registrationNo?: string | null }): string | null {
  if (!(REGISTRATION_STATUSES as readonly string[]).includes(v.registrationStatus)) return "Pick a valid registration status.";
  if (v.registrationStatus === "APPLIED" && !v.rtoApplicationNo?.trim()) return "Enter the RTO application number.";
  if (v.registrationStatus === "REGISTERED" && !v.registrationNo?.trim()) return "Enter the registration number.";
  return null;
}

export function subsidyError(v: { subsidyApplicable: boolean; subsidyStatus: string; subsidyScheme?: string | null; subsidyAmount?: Num; remarks?: string | null }): string | null {
  if (!(SUBSIDY_STATUSES as readonly string[]).includes(v.subsidyStatus)) return "Pick a valid subsidy status.";
  if (!v.subsidyApplicable) return v.subsidyStatus === "NOT_APPLICABLE" ? null : "Mark the booking as subsidy-eligible first.";
  if (v.subsidyStatus === "NOT_APPLICABLE") return "Pick the subsidy status.";
  if (!v.subsidyScheme?.trim()) return "Enter the subsidy scheme.";
  if (["APPROVED", "DISBURSED"].includes(v.subsidyStatus) && !(Number(v.subsidyAmount) > 0)) return "Enter the approved subsidy amount.";
  return null;
}
