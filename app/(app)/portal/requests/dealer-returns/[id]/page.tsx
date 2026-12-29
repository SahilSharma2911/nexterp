import { redirect, notFound } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  Clock,
  ArrowUpFromLine,
  CheckCircle2,
  XCircle,
  Truck,
  PackageCheck,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { getSession } from "@/lib/auth";
import { getDistributorInfo } from "@/lib/services/distributor-allocation";
import { getDistributorDealerReturn } from "@/lib/services/dealer-returns";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DistributorReturnActions } from "@/modules/portal/distributor-return-actions";
import { ForwardReplacementButton } from "@/modules/portal/forward-replacement-button";
import { ConfirmReceiptButton } from "@/modules/portal/confirm-receipt-button";
import { fmtDateTime } from "@/lib/format";

export const metadata = { title: "Dealer return · Seeka Motor" };
export const dynamic = "force-dynamic";

const STAGE: Record<
  string,
  { label: string; tone: string; icon: LucideIcon; note: string }
> = {
  AWAITING_YOU: {
    label: "Awaiting your review",
    tone: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
    icon: Clock,
    note: "Your dealer sent this return to you. Escalate it to Seeka, or decline it back to the dealer.",
  },
  ESCALATED: {
    label: "Escalated to Seeka",
    tone: "bg-indigo-500/15 text-indigo-600 dark:text-indigo-400",
    icon: ArrowUpFromLine,
    note: "You forwarded this to Seeka — they will scrap or replace it.",
  },
  REPLACING_TO_DIST: {
    label: "Replacement incoming to you",
    tone: "bg-indigo-500/15 text-indigo-600 dark:text-indigo-400",
    icon: Truck,
    note: "Seeka accepted it and dispatched a replacement to you. Confirm receipt, then forward it to the dealer.",
  },
  AT_DISTRIBUTOR: {
    label: "Received — forward to dealer",
    tone: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
    icon: PackageCheck,
    note: "You've received the replacement. Forward it on to the dealer to finish the return.",
  },
  REPLACING_TO_DEALER: {
    label: "Replacement in transit to dealer",
    tone: "bg-indigo-500/15 text-indigo-600 dark:text-indigo-400",
    icon: Truck,
    note: "The replacement is on its way to the dealer — in transit until they confirm receipt.",
  },
  COMPLETE: {
    label: "Replacement received",
    tone: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
    icon: PackageCheck,
    note: "The dealer confirmed receipt of the replacement — this return is complete.",
  },
  RESOLVED: {
    label: "Resolved by Seeka",
    tone: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
    icon: CheckCircle2,
    note: "Seeka has accepted and resolved this return.",
  },
  DECLINED: {
    label: "Declined",
    tone: "bg-rose-500/15 text-rose-600 dark:text-rose-400",
    icon: XCircle,
    note: "This return was declined back to the dealer — the stock stays with them.",
  },
};

function Step({ label, at }: { label: string; at: string | null }) {
  return (
    <li className="flex gap-3">
      <span className="mt-1 size-2.5 shrink-0 rounded-full bg-primary" />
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

export default async function DistributorReturnDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getSession();
  if (!session?.dealerId) redirect("/portal");

  const info = await getDistributorInfo(session.dealerId);
  if (!info?.isDistributor) notFound();

  const { id } = await params;
  const r = await getDistributorDealerReturn(info.id, id);
  if (!r) notFound();

  const s = STAGE[r.stage] ?? STAGE.AWAITING_YOU;
  const StageIcon = s.icon;

  return (
    <>
      <div className="mb-1">
        <Link
          href="/portal/requests?tab=dealerreturns"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" /> Dealer returns
        </Link>
      </div>
      <PageHeader
        title={r.name}
        subtitle={`From ${r.dealerName ?? "a dealer"} · raised ${fmtDateTime(r.postingAt)}`}
        actions={
          <div className="flex items-center gap-2">
            <Badge className={s.tone} variant="secondary">
              {s.label}
            </Badge>
            {r.actionable && (
              <DistributorReturnActions
                id={r.id}
                name={r.name}
                dealerName={r.dealerName}
              />
            )}
          </div>
        }
      />

      {/* Stage banner */}
      <div className="mb-5 flex items-start gap-3 rounded-xl border bg-card p-4">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted">
          <StageIcon className="size-5 text-muted-foreground" />
        </span>
        <div>
          <p className="text-sm font-medium">{s.label}</p>
          <p className="text-sm text-muted-foreground">{s.note}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {r.writeOff ? "Scrap / replace" : "Restock"}
            {r.reason ? ` · ${r.reason}` : ""}
          </p>
          {r.replacement && (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {r.replacement.confirmRequestId && (
                <ConfirmReceiptButton requestId={r.replacement.confirmRequestId} />
              )}
              {r.replacement.canForward && (
                <ForwardReplacementButton
                  returnId={r.id}
                  dealerName={r.dealerName}
                />
              )}
            </div>
          )}
        </div>
      </div>

      {/* Activity */}
      <Card className="mb-5">
        <CardHeader>
          <CardTitle className="text-sm">Activity</CardTitle>
        </CardHeader>
        <CardContent>
          <ol className="space-y-4">
            <Step label={`Raised by ${r.dealerName ?? "the dealer"}`} at={r.postingAt} />
            {r.events.map((e, i) => (
              <Step key={i} label={e} at={null} />
            ))}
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

      {/* Dealer's remark */}
      {r.note && (
        <Card className="mt-4">
          <CardContent className="p-4 text-sm">
            <p className="text-[11px] tracking-wide text-muted-foreground uppercase">
              Dealer&apos;s remark
            </p>
            <p className="mt-1">{r.note}</p>
          </CardContent>
        </Card>
      )}
    </>
  );
}
