import { redirect, notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Clock, CheckCircle2, XCircle, Undo2, Truck } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { getSession } from "@/lib/auth";
import { getPortalDealerReturn } from "@/lib/services/dealer-returns";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmReceiptButton } from "@/modules/portal/confirm-receipt-button";
import { fmtDateTime } from "@/lib/format";

export const metadata = { title: "Return · Seeka Motor" };
export const dynamic = "force-dynamic";

const STATUS: Record<string, { tone: string; icon: LucideIcon; note: string }> = {
  Pending: {
    tone: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
    icon: Clock,
    note: "Awaiting review — nothing has moved out of your stock yet.",
  },
  Accepted: {
    tone: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
    icon: CheckCircle2,
    note: "Accepted — the stock has been scrapped / restocked (a replacement is sent for damaged items).",
  },
  Rejected: {
    tone: "bg-red-500/15 text-red-600 dark:text-red-400",
    icon: XCircle,
    note: "This return was declined — the stock stays with you.",
  },
};

function Step({
  label,
  at,
  tone = "default",
}: {
  label: string;
  at: string | null;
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
        </p>
      </div>
    </li>
  );
}

export default async function PortalReturnDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getSession();
  if (!session?.dealerId) redirect("/portal");

  const { id } = await params;
  const r = await getPortalDealerReturn(session.dealerId, id);
  if (!r) notFound();

  const s = STATUS[r.status] ?? STATUS.Pending;
  const StatusIcon = s.icon;
  const terminal =
    r.status === "Accepted" ? "green" : r.status === "Rejected" ? "red" : "default";

  return (
    <>
      <div className="mb-1">
        <Link
          href="/portal/requests?tab=returns"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" /> Returns & replacements
        </Link>
      </div>
      <PageHeader
        title={r.name}
        subtitle={`Raised ${fmtDateTime(r.postingAt)}${r.createdBy ? ` · ${r.createdBy}` : ""}`}
        actions={
          <Badge className={s.tone} variant="secondary">
            {r.status}
          </Badge>
        }
      />

      {/* Status banner */}
      <div className="mb-5 flex items-start gap-3 rounded-xl border bg-card p-4">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted">
          <StatusIcon className="size-5 text-muted-foreground" />
        </span>
        <div>
          <p className="text-sm font-medium">{r.status}</p>
          <p className="text-sm text-muted-foreground">{s.note}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Reviewed by {r.reviewer} · {r.writeOff ? "Scrap / replace" : "Restock"}
            {r.reason ? ` · ${r.reason}` : ""}
          </p>
        </div>
      </div>

      {/* Replacement handshake — in transit until the dealer confirms receipt. */}
      {r.replacement && (
        <div className="mb-5 flex items-start gap-3 rounded-xl border bg-card p-4">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted">
            <Truck className="size-5 text-muted-foreground" />
          </span>
          <div className="flex-1">
            <p className="text-sm font-medium">
              Replacement{" "}
              <span className="font-mono text-xs">{r.replacement.name}</span>{" "}
              {r.replacement.inTransit ? (
                <Badge
                  variant="secondary"
                  className="bg-indigo-500/15 text-indigo-600 dark:text-indigo-400"
                >
                  In transit
                </Badge>
              ) : (
                <Badge
                  variant="secondary"
                  className="bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                >
                  Received
                </Badge>
              )}
            </p>
            <p className="text-sm text-muted-foreground">
              {r.replacement.inTransit
                ? "A fresh unit is on its way. Confirm receipt once it reaches your warehouse."
                : `Received ${r.replacement.receivedAt ? fmtDateTime(r.replacement.receivedAt) : ""}.`}
            </p>
            {r.replacement.inTransit && (
              <div className="mt-2">
                <ConfirmReceiptButton requestId={r.replacement.id} />
              </div>
            )}
          </div>
        </div>
      )}

      {/* Replacement approved but still travelling via the distributor. */}
      {!r.replacement && r.replacementPendingAtDistributor && (
        <div className="mb-5 flex items-start gap-3 rounded-xl border bg-card p-4">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted">
            <Truck className="size-5 text-muted-foreground" />
          </span>
          <div>
            <p className="text-sm font-medium">Replacement on the way</p>
            <p className="text-sm text-muted-foreground">
              Seeka approved a replacement — it&apos;s being routed through your
              distributor and will reach you shortly.
            </p>
          </div>
        </div>
      )}

      {/* Activity */}
      <Card className="mb-5">
        <CardHeader>
          <CardTitle className="text-sm">Activity</CardTitle>
        </CardHeader>
        <CardContent>
          <ol className="space-y-4">
            <Step label="Return raised" at={r.postingAt} />
            {r.events.map((e, i) => (
              <Step key={i} label={e.label} at={e.at} />
            ))}
            {r.status === "Accepted" && <Step label="Accepted" at={null} tone="green" />}
            {r.status === "Rejected" && <Step label="Rejected" at={null} tone="red" />}
          </ol>
        </CardContent>
      </Card>

      {/* Items */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Items returned</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-y text-left text-xs text-muted-foreground">
                <th className="p-3 font-medium">Item</th>
                <th className="p-3 text-right font-medium">Qty</th>
              </tr>
            </thead>
            <tbody>
              {r.lines.map((l, i) => (
                <tr key={i} className="border-b last:border-0">
                  <td className="p-3">
                    <span className="font-mono text-[11px] text-muted-foreground">
                      {l.itemCode}
                    </span>{" "}
                    {l.itemName}
                  </td>
                  <td className="p-3 text-right tabular-nums">
                    {l.qty} {l.uom}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Remark */}
      {r.note && (
        <Card className="mt-4">
          <CardContent className="p-4 text-sm">
            <p className="flex items-center gap-1.5 text-[11px] tracking-wide text-muted-foreground uppercase">
              <Undo2 className="size-3.5" /> Your remark
            </p>
            <p className="mt-1">{r.note}</p>
          </CardContent>
        </Card>
      )}
    </>
  );
}
