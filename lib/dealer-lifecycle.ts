// Dealer lifecycle rules (PRD §4.2) — pure, unit-tested, shared by server + UI.

export const DEALER_STATUSES = [
  "DRAFT", "SUBMITTED", "UNDER_REVIEW", "APPROVED", "ACTIVE", "SUSPENDED", "INACTIVE", "TERMINATED",
] as const;
export type DealerStatus = (typeof DEALER_STATUSES)[number];

export const DEALER_STATUS_LABELS: Record<DealerStatus, string> = {
  DRAFT: "Draft", SUBMITTED: "Submitted", UNDER_REVIEW: "Under review", APPROVED: "Approved",
  ACTIVE: "Active", SUSPENDED: "Suspended", INACTIVE: "Inactive", TERMINATED: "Terminated",
};

/** Allowed next steps. Sending back to DRAFT = "return for changes". */
export const DEALER_FLOW: Record<DealerStatus, DealerStatus[]> = {
  DRAFT: ["SUBMITTED"],
  SUBMITTED: ["UNDER_REVIEW", "DRAFT"],
  UNDER_REVIEW: ["APPROVED", "DRAFT"],
  APPROVED: ["ACTIVE"],
  ACTIVE: ["SUSPENDED", "INACTIVE"],
  SUSPENDED: ["ACTIVE", "INACTIVE", "TERMINATED"],
  INACTIVE: ["ACTIVE", "TERMINATED"],
  TERMINATED: [],
};

/** Steps that need an admin (central CRM admin / system admin). */
export const ADMIN_STEPS = new Set<DealerStatus>(["APPROVED", "ACTIVE", "SUSPENDED", "INACTIVE", "TERMINATED"]);
/** Steps that must say why. */
export const REASON_STEPS = new Set<DealerStatus>(["DRAFT", "SUSPENDED", "INACTIVE", "TERMINATED"]);

export const DEALER_DOC_TYPES = ["GST_CERTIFICATE", "PAN", "REGISTRATION", "AGREEMENT", "SIGNATORY", "OTHER"] as const;
export const DEALER_DOC_LABELS: Record<string, string> = {
  GST_CERTIFICATE: "GST certificate", PAN: "PAN", REGISTRATION: "Business registration",
  AGREEMENT: "Dealer agreement", SIGNATORY: "Authorised signatory", OTHER: "Other",
};
/** Documents a dealer needs before approval. */
export const REQUIRED_FOR_APPROVAL = ["GST_CERTIFICATE", "AGREEMENT"] as const;

export function dealerTransitionError(
  from: string,
  to: string,
  ctx: { isAdmin: boolean; reason?: string | null; docTypes: string[] },
): string | null {
  const next = DEALER_FLOW[from as DealerStatus] ?? [];
  if (!next.includes(to as DealerStatus))
    return `A ${from.toLowerCase().replace(/_/g, " ")} dealer can't move to ${to.toLowerCase().replace(/_/g, " ")}.`;
  if (ADMIN_STEPS.has(to as DealerStatus) && !ctx.isAdmin) return "Only an admin can approve, activate, suspend or terminate a dealer.";
  if (REASON_STEPS.has(to as DealerStatus) && !ctx.reason?.trim()) return "Give a reason for this step.";
  if (to === "APPROVED") {
    const missing = REQUIRED_FOR_APPROVAL.filter((t) => !ctx.docTypes.includes(t));
    if (missing.length) return `Upload the ${missing.map((m) => DEALER_DOC_LABELS[m]).join(" and ")} before approving.`;
  }
  return null;
}
