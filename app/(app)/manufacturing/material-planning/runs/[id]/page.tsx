import Link from "next/link";
import { notFound } from "next/navigation";
import { ClipboardList } from "lucide-react";
import { getMaterialPlanRun } from "@/lib/services/material-planning";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { fmtDateTime, fmtMoney, fmtQty } from "@/lib/format";
import { ProceedToProductionButton } from "@/features/production-plans/proceed-to-production-button";

export const metadata = { title: "Saved Plan · Seeka Motor" };
export const dynamic = "force-dynamic";

export default async function PlanRunDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const run = await getMaterialPlanRun(id);
  if (!run) notFound();

  // Must-procure → open the material request form, prefilled with the net
  // shortage and a reference to this plan (same form used everywhere).
  const procureHref =
    `/manufacturing/allocations/requests/new?items=${encodeURIComponent(
      run.lines
        .filter((l) => l.netShortage > 0)
        .map((l) => `${l.itemId}:${Math.ceil(l.netShortage)}`)
        .join(","),
    )}&ref=${encodeURIComponent(
      `Material plan: ${run.finishedItemCode} ×${run.targetQty} (${run.bomName})`,
    )}`;

  return (
    <>
      <PageHeader
        title={`${run.bomName} · ${fmtQty(run.targetQty)} unit(s)`}
        subtitle={`Snapshot saved ${fmtDateTime(run.createdAt)}${run.runBy ? ` by ${run.runBy}` : ""}${run.warehouseName ? ` · ${run.warehouseName}` : " · all warehouses"}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {run.anyNetShortage && (
              <Button asChild size="sm">
                <Link href={procureHref}>
                  <ClipboardList className="size-4" /> Raise purchase request
                </Link>
              </Button>
            )}
            <ProceedToProductionButton bomId={run.bomId} />
          </div>
        }
      />

      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <div className="rounded-lg border bg-card p-4">
          <p className="text-xs text-muted-foreground">Buildable at the time</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">
            {fmtQty(run.buildable)}
          </p>
          <p className="text-xs text-muted-foreground">{run.finishedItemCode}</p>
        </div>
        <div className="rounded-lg border bg-card p-4">
          <p className="text-xs text-muted-foreground">Status</p>
          <p
            className={cn(
              "mt-1 text-lg font-semibold",
              run.anyNetShortage
                ? "text-red-600"
                : run.anyShortage
                  ? "text-amber-600"
                  : "text-emerald-600",
            )}
          >
            {run.anyNetShortage
              ? "Must procure"
              : run.anyShortage
                ? "Incoming covers"
                : "Can build"}
          </p>
        </div>
        <div className="rounded-lg border bg-card p-4">
          <p className="text-xs text-muted-foreground">To procure</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">
            {fmtMoney(run.totalNetShortageValue)}
          </p>
          <p className="text-xs text-muted-foreground">net of incoming POs</p>
        </div>
      </div>

      <Card>
        <CardContent className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-xs text-muted-foreground">
                <th className="p-3 font-medium">Material</th>
                <th className="p-3 text-right font-medium">Per unit</th>
                <th className="p-3 text-right font-medium">Required</th>
                <th className="p-3 text-right font-medium">Wastage</th>
                <th className="p-3 text-right font-medium">Total need</th>
                <th className="p-3 text-right font-medium">Available</th>
                <th className="p-3 text-right font-medium">Incoming</th>
                <th className="p-3 text-right font-medium">Net short</th>
                <th className="p-3 font-medium">Action</th>
              </tr>
            </thead>
            <tbody>
              {run.lines.map((l) => {
                const net = l.perUnit * run.targetQty;
                const wastage = Math.max(0, l.required - net);
                return (
                <tr key={l.itemId} className="border-b last:border-0">
                  <td className="p-3">
                    <span className="font-mono text-xs">{l.itemCode}</span>
                    <span className="ml-2 text-muted-foreground">{l.itemName}</span>
                  </td>
                  <td className="p-3 text-right tabular-nums text-muted-foreground">
                    {fmtQty(l.perUnit)}
                  </td>
                  <td className="p-3 text-right tabular-nums">
                    {fmtQty(net)}
                  </td>
                  <td className="p-3 text-right tabular-nums text-amber-600">
                    {wastage > 0 ? `+${fmtQty(wastage)}` : "—"}
                  </td>
                  <td className="p-3 text-right font-medium tabular-nums">
                    {fmtQty(l.required)} {l.uom}
                  </td>
                  <td className="p-3 text-right tabular-nums">
                    {fmtQty(l.available)}
                  </td>
                  <td className="p-3 text-right tabular-nums text-muted-foreground">
                    {l.expectedReceipts > 0 ? fmtQty(l.expectedReceipts) : "—"}
                  </td>
                  <td
                    className={cn(
                      "p-3 text-right font-medium tabular-nums",
                      l.netShortage > 0
                        ? "text-red-600 dark:text-red-400"
                        : l.shortage > 0
                          ? "text-amber-600 dark:text-amber-400"
                          : "text-muted-foreground",
                    )}
                  >
                    {l.netShortage > 0
                      ? fmtQty(l.netShortage)
                      : l.shortage > 0
                        ? `(${fmtQty(l.shortage)})`
                        : "—"}
                  </td>
                  <td className="p-3">{l.suggestedAction}</td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </>
  );
}
