import { CheckCircle2, Clock, FileText, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";

// A prominent, consistent maker-checker banner for every submittable document
// (BoM, Purchase/Sales Order, Stock Entry …). It states who is responsible for
// approval in every state — Draft, Pending, Approved, Rejected — so the reviewer
// is always visible at the top of the page, not buried next to a button.

type ApprovalState = "DRAFT" | "PENDING" | "APPROVED" | "REJECTED";

function normalize(status: string | null | undefined): ApprovalState {
  const s = (status ?? "DRAFT").toUpperCase();
  if (s === "PENDING" || s === "APPROVED" || s === "REJECTED") return s;
  return "DRAFT";
}

function fmtWhen(iso?: string | null) {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function ApprovalNotice({
  status,
  reviewer,
  approvedBy,
  approvedAt,
  rejectedReason,
  className,
}: {
  status: string | null | undefined;
  reviewer: string;
  approvedBy?: string | null;
  approvedAt?: string | null;
  rejectedReason?: string | null;
  className?: string;
}) {
  const state = normalize(status);
  const when = fmtWhen(approvedAt);

  const config: Record<
    ApprovalState,
    { icon: typeof Clock; tone: string; title: string; body: React.ReactNode }
  > = {
    DRAFT: {
      icon: FileText,
      tone: "border-sky-300 bg-sky-50 text-sky-900 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-200",
      title: `Review by ${reviewer}`,
      body: (
        <>
          This is a draft. Once submitted, <b>{reviewer}</b> must approve it before
          it takes effect.
        </>
      ),
    },
    PENDING: {
      icon: Clock,
      tone: "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200",
      title: `Awaiting ${reviewer}`,
      body: (
        <>
          Submitted for approval. Nothing takes effect until <b>{reviewer}</b>{" "}
          approves it.
        </>
      ),
    },
    APPROVED: {
      icon: CheckCircle2,
      tone: "border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200",
      title: "Approved",
      body: (
        <>
          Approved
          {approvedBy ? (
            <>
              {" "}
              by <b>{approvedBy}</b>
            </>
          ) : null}
          {when ? ` on ${when}` : null}. Reviewer: {reviewer}.
        </>
      ),
    },
    REJECTED: {
      icon: XCircle,
      tone: "border-red-300 bg-red-50 text-red-900 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200",
      title: "Rejected",
      body: (
        <>
          {rejectedReason ? (
            <>
              Rejected — <i>{rejectedReason}</i>.{" "}
            </>
          ) : (
            "Rejected. "
          )}
          Edit and resubmit for <b>{reviewer}</b> to review again.
        </>
      ),
    },
  };

  const c = config[state];
  const Icon = c.icon;

  return (
    <div
      className={cn(
        "flex items-start gap-3 rounded-lg border p-3 text-sm",
        c.tone,
        className,
      )}
    >
      <Icon className="mt-0.5 size-4 shrink-0" />
      <div className="space-y-0.5">
        <p className="font-medium">{c.title}</p>
        <p className="text-xs opacity-90">{c.body}</p>
      </div>
    </div>
  );
}
