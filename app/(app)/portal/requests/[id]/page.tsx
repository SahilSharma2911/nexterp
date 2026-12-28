import { redirect, notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, Clock, Truck, XCircle, PackageCheck } from "lucide-react";
import { ConfirmReceiptButton } from "@/modules/portal/confirm-receipt-button";
import type { LucideIcon } from "lucide-react";
import { getSession } from "@/lib/auth";
import { getItemRequest } from "@/lib/services/item-requests";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { fmtDateTime } from "@/lib/format";

export const metadata = { title: "Request · Seeka Motor" };
export const dynamic = "force-dynamic";

const STATUS: Record<
  string,
  { label: string; tone: string; icon: LucideIcon; note: string }
> = {
  PENDING: {
    label: "Pending approval",
    tone: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
    icon: Clock,
    note: "Seeka Motors is reviewing your request.",
  },
  APPROVED: {
    label: "Approved",
    tone: "bg-blue-500/15 text-blue-600 dark:text-blue-400",
    icon: CheckCircle2,
    note: "Approved — stock will be dispatched to your warehouse shortly.",
  },
  PARTIALLY_APPROVED: {
    label: "Partly approved",
    tone: "bg-blue-500/15 text-blue-600 dark:text-blue-400",
    icon: CheckCircle2,
    note: "Part of this request was approved — the rest is still being sourced.",
  },
  FULFILLED: {
    label: "Fulfilled",
    tone: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
    icon: Truck,
    note: "Dispatched — the stock is now in your warehouse. Check My Stock.",
  },
  REJECTED: {
    label: "Rejected",
    tone: "bg-red-500/15 text-red-600 dark:text-red-400",
    icon: XCircle,
    note: "This request was not approved.",
  },
  CANCELLED: {
    label: "Cancelled",
    tone: "bg-muted text-muted-foreground",
    icon: XCircle,
    note: "This request was cancelled.",
  },
};

function Step({
  label,
  at,
  note,
  by,
  tone = "default",
}: {
  label: string;
  at: string | null;
  note?: string | null;
  by?: string | null;
  tone?: "default" | "green" | "red";
}) {
  const dot =
    tone === "green" ? "bg-emerald-500" : tone === "red" ? "bg-red-500" : "bg-primary";
  return (
    <li className="flex gap-3">
      <span className={`mt-1 size-2.5 shrink-0 rounded-full ${dot}`} />
      <div className="min-w-0">
        <p className="text-sm font-medium">
          {label}
          {at && (
            <span className="ml-2 font-normal text-muted-foreground">
              {fmtDateTime(at)}
            </span>
          )}
          {by && <span className="ml-1 text-xs text-muted-foreground">· {by}</span>}
        </p>
        {note && (
          <p className="mt-0.5 rounded-md bg-muted/50 px-2.5 py-1.5 text-sm text-muted-foreground">
            “{note}”
          </p>
        )}
      </div>
    </li>
  );
}

export default async function PortalRequestDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getSession();
  if (!session?.dealerId) redirect("/portal");

  const { id } = await params;
  const r = await getItemRequest(id);
  // Scope: a dealer can only open their own requests.
  if (!r || r.dealerId !== session.dealerId) notFound();

  // A fulfilled allocation is "in transit" until the dealer confirms receipt,
  // then "received". Both are display states layered over the FULFILLED status.
  const inTransit = r.status === "FULFILLED" && !r.receivedAt;
  const received = r.status === "FULFILLED" && !!r.receivedAt;
  const s = inTransit
    ? {
        label: "In transit",
        tone: "bg-indigo-500/15 text-indigo-600 dark:text-indigo-400",
        icon: Truck,
        note: "Dispatched by Seeka — confirm receipt once the stock reaches your warehouse.",
      }
    : received
      ? {
          label: "Received",
          tone: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
          icon: PackageCheck,
          note: "You confirmed receipt — the stock is in your warehouse. See My Stock.",
        }
      : (STATUS[r.status] ?? STATUS.PENDING);
  const StatusIcon = s.icon;

  return (
    <>
      <div className="mb-1">
        <Link
          href="/portal/requests"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" /> My Requests
        </Link>
      </div>
      <PageHeader
        title={r.name}
        subtitle={`Raised ${fmtDateTime(r.createdAt)}`}
        actions={
          <div className="flex items-center gap-2">
            <Badge className={s.tone} variant="secondary">
              {s.label}
            </Badge>
            {inTransit && <ConfirmReceiptButton requestId={r.id} />}
          </div>
        }
      />

      {/* Status banner */}
      <div className="mb-5 flex items-start gap-3 rounded-xl border bg-card p-4">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted">
          <StatusIcon className="size-5 text-muted-foreground" />
        </span>
        <div>
          <p className="text-sm font-medium">{s.label}</p>
          <p className="text-sm text-muted-foreground">{s.note}</p>
          {r.status === "FULFILLED" && r.fulfilmentEntryNo && (
            <p className="mt-0.5 text-xs text-muted-foreground">
              Dispatch note {r.fulfilmentEntryNo}
              {r.fulfilledAt ? ` · ${fmtDateTime(r.fulfilledAt)}` : ""}
              {received && r.receivedAt
                ? ` · received ${fmtDateTime(r.receivedAt)}`
                : ""}
            </p>
          )}
          {inTransit && (
            <div className="mt-2">
              <ConfirmReceiptButton requestId={r.id} />
            </div>
          )}
          {r.status === "REJECTED" && r.rejectionReason && (
            <p className="mt-0.5 text-xs text-red-600">Reason: {r.rejectionReason}</p>
          )}
        </div>
      </div>

      {/* Activity — each step, with the note left on it */}
      <Card className="mb-5">
        <CardHeader>
          <CardTitle className="text-sm">Activity</CardTitle>
        </CardHeader>
        <CardContent>
          <ol className="space-y-4">
            <Step
              label="Request raised"
              at={r.createdAt}
              note={r.remarks}
              by={r.requestedBy}
            />
            {r.rejectionReason ? (
              <Step label="Rejected" at={r.decidedAt} note={r.rejectionReason} by={r.decidedBy} tone="red" />
            ) : (
              (r.decidedAt || r.status === "APPROVED" || r.status === "PARTIALLY_APPROVED") && (
                <Step
                  label={r.status === "PARTIALLY_APPROVED" ? "Partly approved" : "Approved"}
                  at={r.decidedAt}
                  note={r.approvalNote}
                  by={r.decidedBy}
                />
              )
            )}
            {r.fulfilledAt && (
              <Step
                label="Dispatched (in transit)"
                at={r.fulfilledAt}
                note={r.fulfilmentEntryNo ? `Dispatch note ${r.fulfilmentEntryNo}` : null}
              />
            )}
            {r.receivedAt && (
              <Step
                label="Received by you"
                at={r.receivedAt}
                note={r.receiptNote}
                tone="green"
              />
            )}
          </ol>
        </CardContent>
      </Card>

      {/* Items */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Items</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-y text-left text-xs text-muted-foreground">
                <th className="p-3 font-medium">Item</th>
                <th className="p-3 text-right font-medium">Requested</th>
                <th className="p-3 text-right font-medium">Approved</th>
                <th className="p-3 text-right font-medium">Dispatched</th>
              </tr>
            </thead>
            <tbody>
              {r.lines.map((l) => (
                <tr key={l.id} className="border-b last:border-0">
                  <td className="p-3">
                    <span className="font-mono text-[11px] text-muted-foreground">
                      {l.itemCode}
                    </span>{" "}
                    {l.itemName}
                  </td>
                  <td className="p-3 text-right tabular-nums">
                    {l.requestedQty} {l.uom}
                  </td>
                  <td className="p-3 text-right tabular-nums">{l.approvedQty}</td>
                  <td className="p-3 text-right tabular-nums">{l.fulfilledQty}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Meta */}
      {(r.remarks || r.referenceNo || r.requiredBy) && (
        <Card className="mt-4">
          <CardContent className="grid gap-4 p-4 sm:grid-cols-3 text-sm">
            {r.referenceNo && (
              <div>
                <p className="text-[11px] tracking-wide text-muted-foreground uppercase">
                  Reference
                </p>
                <p className="mt-0.5 font-medium">{r.referenceNo}</p>
              </div>
            )}
            {r.requiredBy && (
              <div>
                <p className="text-[11px] tracking-wide text-muted-foreground uppercase">
                  Required by
                </p>
                <p className="mt-0.5 font-medium">{fmtDateTime(r.requiredBy)}</p>
              </div>
            )}
            {r.remarks && (
              <div className="sm:col-span-3">
                <p className="text-[11px] tracking-wide text-muted-foreground uppercase">
                  Remarks
                </p>
                <p className="mt-0.5">{r.remarks}</p>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </>
  );
}
