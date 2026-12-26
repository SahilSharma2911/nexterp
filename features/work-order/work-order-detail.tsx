"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Lock,
  PackageCheck,
  PackageMinus,
  PackagePlus,
  Factory,
  TriangleAlert,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { useCanWrite } from "@/components/session-context";
import { PageHeader } from "@/components/page-header";
import { fmtMoney, fmtQty, fmtRate, fmtDateTime } from "@/lib/format";
import { WorkOrderStatusBadge } from "./status-badge";
import {
  useCancelWorkOrder,
  useFinishWorkOrder,
  useIssueWorkOrderMaterials,
  useReceiveWorkOrderFG,
  useReleaseWorkOrder,
  useReturnWorkOrderMaterials,
  useScrapWorkOrderMaterials,
  useWorkOrder,
} from "./queries";

const round6 = (n: number) => Math.round((n + Number.EPSILON) * 1e6) / 1e6;

// Friendly verb for each stock-entry purpose in the production history.
const SE_PURPOSE: Record<string, string> = {
  MANUFACTURE: "Produced",
  MATERIAL_ISSUE: "Materials consumed",
  MATERIAL_TRANSFER: "Materials transferred in",
  MATERIAL_RECEIPT: "Materials received",
  REPACK: "Repacked",
};

function Meta({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-0.5 text-sm font-medium">{value}</p>
    </div>
  );
}

// A compact figure tile for the work order's own real numbers.
function Figure({
  label,
  value,
  sub,
  tone,
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: "danger";
}) {
  return (
    <div>
      <p className="text-[11px] font-medium text-muted-foreground">{label}</p>
      <p
        className={
          "mt-0.5 text-lg font-bold tabular-nums leading-tight" +
          (tone === "danger" ? " text-red-600 dark:text-red-400" : "")
        }
      >
        {value}
      </p>
      {sub && <p className="text-[10px] text-muted-foreground">{sub}</p>}
    </div>
  );
}

export function WorkOrderDetail({ workOrderId }: { workOrderId: string }) {
  const canWrite = useCanWrite("manufacturing");
  const { data: w, isLoading } = useWorkOrder(workOrderId);
  const release = useReleaseWorkOrder();
  const issue = useIssueWorkOrderMaterials();
  const receive = useReceiveWorkOrderFG();
  const finish = useFinishWorkOrder();
  const cancel = useCancelWorkOrder();
  const returnMat = useReturnWorkOrderMaterials();
  const scrapMat = useScrapWorkOrderMaterials();

  const [issueOpen, setIssueOpen] = useState(false);
  const [receiveOpen, setReceiveOpen] = useState(false);
  const [finishOpen, setFinishOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [issueQtys, setIssueQtys] = useState<Record<string, number>>({});
  const [receiveQty, setReceiveQty] = useState(0);
  const [rejectQty, setRejectQty] = useState(0);
  const [finishQty, setFinishQty] = useState(0);
  const [dmgQty, setDmgQty] = useState(0);
  const [prodTab, setProdTab] = useState<"good" | "damaged">("good");
  const [advancedOpen, setAdvancedOpen] = useState(false);
  // null = closed; "return" | "scrap" = which material action modal is open
  const [matAction, setMatAction] = useState<null | "return" | "scrap">(null);
  const [matQtys, setMatQtys] = useState<Record<string, number>>({});

  function openMatAction(kind: "return" | "scrap") {
    if (!w) return;
    const seed: Record<string, number> = {};
    for (const it of w.items) {
      const unused = round6(
        it.issuedQty - it.consumedQty - it.returnedQty - it.scrapQty,
      );
      if (unused > 1e-6) seed[it.itemId] = unused;
    }
    setMatQtys(seed);
    setMatAction(kind);
  }

  function submitMatAction() {
    if (!w || !matAction) return;
    const lines = Object.entries(matQtys)
      .map(([itemId, qty]) => ({ itemId, qty: Number(qty) }))
      .filter((l) => l.qty > 0);
    if (!lines.length) return;
    const m = matAction === "return" ? returnMat : scrapMat;
    m.mutate(
      { id: w.id, lines },
      { onSuccess: () => setMatAction(null) },
    );
  }

  // One click to send every unused issued component back to the store — the
  // common "production used less than issued" case (MoM #7 shortfall).
  function returnAllUnused() {
    if (!w) return;
    const lines = w.items
      .map((it) => ({
        itemId: it.itemId,
        qty: round6(
          it.issuedQty - it.consumedQty - it.returnedQty - it.scrapQty,
        ),
      }))
      .filter((l) => l.qty > 1e-6);
    if (lines.length) returnMat.mutate({ id: w.id, lines });
  }

  // Good + scrapped units both count toward the order — scrapping the last one
  // completes the WO, so "remaining to make" nets out rejects too.
  const remaining = w ? round6(w.qty - w.producedQty - w.rejectedQty) : 0;

  function openIssue() {
    if (!w) return;
    const seed: Record<string, number> = {};
    for (const it of w.items) {
      const out = round6(it.requiredQty - it.issuedQty);
      if (out > 1e-6) seed[it.itemId] = out;
    }
    setIssueQtys(seed);
    setIssueOpen(true);
  }

  function openReceive() {
    setReceiveQty(remaining);
    setRejectQty(0);
    setReceiveOpen(true);
  }

  function openFinish() {
    setFinishQty(remaining);
    setDmgQty(0);
    setProdTab("good");
    setFinishOpen(true);
  }

  if (isLoading || !w) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-9 w-64" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  const canProduce = w.status !== "COMPLETED" && w.status !== "CANCELLED";
  const canCancel = w.producedQty === 0 && w.status !== "CANCELLED";
  // Each component is sourced from its own warehouse (BOM "Issue from", else the
  // item's Default Warehouse). Production is blocked only if some line has none.
  const hasSource = w.items.length > 0 && w.items.every((it) => !!it.warehouseId);
  const missingSource = w.items.filter((it) => !it.warehouseId);
  const hasFg = !!w.fgWarehouseId;

  // Stock shortage check: can current stock back-flush the remaining units?
  // Per component: perUnit × remaining must be available (effective avail adds
  // back this WO's own reservation, which is freed on consume). unitsSupported
  // = how many of the remaining units each component's stock can cover.
  const perUnit = (it: (typeof w.items)[number]) =>
    w.qty > 0 ? it.requiredQty / w.qty : 0;
  const effAvail = (it: (typeof w.items)[number]) => it.available + it.reservedQty;
  const outstanding = (it: (typeof w.items)[number]) =>
    Math.max(0, round6(it.requiredQty - it.issuedQty));
  const unitsSupported = (it: (typeof w.items)[number]) => {
    const pu = perUnit(it);
    if (pu <= 0) return remaining;
    if (effAvail(it) >= outstanding(it) - 1e-6) return remaining; // enough for all
    return Math.floor(effAvail(it) / pu + 1e-6);
  };
  const maxBuildable =
    w.items.length > 0
      ? Math.min(remaining, ...w.items.map(unitsSupported))
      : remaining;
  const shortItems = w.items
    .map((it) => {
      const needed = Math.min(perUnit(it) * remaining, outstanding(it));
      return { it, short: Math.max(0, round6(needed - effAvail(it))) };
    })
    .filter((x) => x.short > 1e-6);
  const shortById = new Map(shortItems.map((x) => [x.it.id, x.short]));
  const hasShortage =
    canProduce && remaining > 1e-6 && maxBuildable < remaining - 1e-6;
  const cantBuildAny = canProduce && remaining > 1e-6 && maxBuildable <= 1e-6;
  // "Request materials" → the material request form, prefilled with the short
  // components and a reference back to this work order (and its BoM).
  const requestStockHref =
    `/manufacturing/allocations/requests/new?items=${encodeURIComponent(
      shortItems.map(({ it, short }) => `${it.itemId}:${Math.ceil(short)}`).join(","),
    )}&ref=${encodeURIComponent(`Work Order ${w.name} (${w.bomName})`)}`;

  // "Raise a return / replacement" carries the work-order context across.
  const returnHref = (qty: number) =>
    `/manufacturing/allocations/returns/new?reason=${encodeURIComponent(
      "Damaged / defective",
    )}&ref=${encodeURIComponent(
      `Work Order ${w.name} (${w.bomName})${qty ? ` — ${fmtQty(qty)} damaged` : ""}`,
    )}`;
  const outstandingToIssue = w.items.some(
    (it) => round6(it.requiredQty - it.issuedQty) > 1e-6,
  );
  // material issued to WIP but not yet consumed/returned/scrapped
  const unusedTotal = w.items.reduce(
    (s, it) =>
      s +
      Math.max(
        0,
        round6(it.issuedQty - it.consumedQty - it.returnedQty - it.scrapQty),
      ),
    0,
  );
  const unusedIssued = unusedTotal > 1e-6;
  const pct = w.qty > 0 ? Math.min(100, (w.producedQty / w.qty) * 100) : 0;
  // Rejected units also count toward the order — show them as a second segment
  // so the bar reaches 100% when everything's been attempted (good + scrapped).
  const pctRej = w.qty > 0 ? Math.min(100 - pct, (w.rejectedQty / w.qty) * 100) : 0;
  const pctDone = Math.round(pct + pctRej);
  const wip = round6(w.consumedValue - w.receivedValue);

  return (
    <div className="space-y-6">
      <PageHeader
        title={w.name}
        subtitle={`${w.itemCode} — ${w.itemName}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <WorkOrderStatusBadge status={w.status} />
            {w.materialsReserved && (
              <span className="inline-flex items-center gap-1 rounded bg-amber-500/15 px-2 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-400">
                <Lock className="size-3" /> Allocated
              </span>
            )}
            {/* One simple action: record what the run produced (good + damaged).
                Materials are consumed from stock automatically; unmade units'
                material simply stays in stock — no separate issue/return step. */}
            {canWrite && canProduce && hasSource && hasFg && remaining > 1e-6 && (
              cantBuildAny ? (
                <Button disabled title="Not enough component stock">
                  <Factory className="size-4" />
                  Record production — low stock
                </Button>
              ) : (
                <Button onClick={openFinish}>
                  <Factory className="size-4" />
                  Record production
                </Button>
              )
            )}
            {canWrite && canCancel && (
              <Button variant="destructive" onClick={() => setCancelOpen(true)}>
                Cancel
              </Button>
            )}
          </div>
        }
      />

      {w.rejectedQty > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800 dark:bg-red-500/10 dark:text-red-300">
          <span>
            <span className="font-medium">
              {fmtQty(w.rejectedQty)} {w.uom}
            </span>{" "}
            recorded as damaged in production — logged for the reject rate, not
            stocked. To send a damaged / replacement item back, raise a return.
          </span>
          <Button asChild size="sm" variant="outline">
            <Link href={returnHref(w.rejectedQty)}>Return / replacement →</Link>
          </Button>
        </div>
      )}

      {!hasSource && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
          {missingSource.length > 0 ? (
            <>
              No source warehouse for{" "}
              <span className="font-medium">
                {missingSource.map((it) => it.itemCode).join(", ")}
              </span>
              . Set an <span className="font-medium">Issue from</span> warehouse on
              the BOM line, or a <span className="font-medium">Default Warehouse</span>{" "}
              on the item.
            </>
          ) : (
            "This Work Order has no components to produce."
          )}
        </div>
      )}

      {hasShortage && (
        <div className="rounded-lg border border-rose-300 bg-rose-50 p-3 text-sm text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
          <p className="font-medium">
            Not enough stock —{" "}
            {maxBuildable > 0
              ? `can build only ${fmtQty(maxBuildable)} of ${fmtQty(remaining)} ${w.uom}.`
              : `can't build any of the ${fmtQty(remaining)} ${w.uom} remaining.`}
          </p>
          <ul className="mt-1 space-y-0.5 text-xs">
            {shortItems.map(({ it, short }) => (
              <li key={it.id}>
                <span className="font-medium">{it.itemCode}</span> — short by{" "}
                <b>{fmtQty(short)}</b> at {it.warehouse ?? "its warehouse"} (have{" "}
                {fmtQty(it.available)})
              </li>
            ))}
          </ul>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {canWrite && (
              <Button asChild size="sm">
                <Link href={requestStockHref}>Request materials →</Link>
              </Button>
            )}
          </div>
          <p className="mt-1.5 text-xs text-rose-700/80 dark:text-rose-300/70">
            Opens a material request prefilled with the shortfall and a reference
            to this work order — review it, then it goes to Purchasing to buy.
          </p>
        </div>
      )}

      <Card className="overflow-hidden">
        <CardContent className="p-5">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            {/* What's being built */}
            <div className="min-w-0">
              <p className="text-xs font-medium text-muted-foreground">Producing</p>
              <Link
                href={`/stock/items/${w.productionItemId}`}
                className="text-lg font-semibold tracking-tight hover:text-primary hover:underline"
              >
                {w.itemName}
              </Link>
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                <span className="font-mono">{w.itemCode}</span>
                <span>·</span>
                <Link href={`/manufacturing/bom/${w.bomId}`} className="font-mono text-primary hover:underline">
                  {w.bomName}
                </Link>
                {w.fgWarehouseId && (
                  <>
                    <span>·</span>
                    <span>
                      into{" "}
                      <Link href={`/stock/warehouses/${w.fgWarehouseId}`} className="text-primary hover:underline">
                        {w.fgWarehouse}
                      </Link>
                    </span>
                  </>
                )}
              </div>
            </div>

            {/* Produced progress */}
            <div className="lg:w-72 lg:shrink-0">
              <div className="flex items-baseline justify-between">
                <span className="text-2xl font-bold tabular-nums">
                  {fmtQty(w.producedQty)}
                  <span className="ml-1 text-sm font-medium text-muted-foreground">
                    / {fmtQty(w.qty)} {w.uom}
                  </span>
                </span>
                <span className="text-sm font-semibold tabular-nums text-primary">{pctDone}%</span>
              </div>
              <div className="mt-1.5 flex h-2.5 w-full overflow-hidden rounded-full bg-muted">
                <div className="h-full bg-primary transition-all" style={{ width: `${pct}%` }} />
                <div className="h-full bg-rose-500/70 transition-all" style={{ width: `${pctRej}%` }} />
              </div>
              <p className="mt-1 text-[11px] text-muted-foreground">
                {fmtQty(w.producedQty)} good
                {w.rejectedQty > 0 && <span className="text-rose-600 dark:text-rose-400"> · {fmtQty(w.rejectedQty)} scrapped</span>}
                {remaining > 1e-6 ? ` · ${fmtQty(remaining)} to make` : " · complete"}
              </p>
            </div>
          </div>

          {/* Real figures for this run — its own numbers, not dashboard stats. */}
          <div className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3 border-t pt-4 sm:grid-cols-4">
            {w.rejectedQty > 0 && (
              <Figure
                label="Rejected (QC)"
                value={`${fmtQty(w.rejectedQty)} ${w.uom}`}
                sub={`${Math.round((w.rejectedQty / (w.producedQty + w.rejectedQty)) * 100)}% of output`}
                tone="danger"
              />
            )}
            <Figure label="WIP value" value={fmtMoney(wip)} sub="issued − absorbed" />
            <Figure label="Issued value" value={fmtMoney(w.consumedValue)} sub="materials to WIP" />
            <Figure label="Received value" value={fmtMoney(w.receivedValue)} sub="absorbed by FG" />
          </div>

          {w.remarks && (
            <p className="mt-4 rounded-lg bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
              {w.remarks}
            </p>
          )}
        </CardContent>
      </Card>

      {/* Advanced: formal issue/reserve before producing. Most shops don't need
          this — "Record production" consumes materials on the spot. Kept for
          teams that want to reserve or issue components up front. */}
      {canWrite && canProduce && hasSource && (
        <div className="text-sm">
          <button
            type="button"
            onClick={() => setAdvancedOpen((o) => !o)}
            className="text-xs text-muted-foreground underline-offset-2 hover:underline"
          >
            {advancedOpen ? "Hide advanced" : "Advanced — reserve / issue materials manually"}
          </button>
          {advancedOpen && (
            <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg border bg-muted/30 p-3">
              {!w.materialsReserved && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={release.isPending}
                  onClick={() => release.mutate(w.id)}
                >
                  <Lock className="size-4" />
                  {release.isPending ? "Allocating…" : "Release & allocate"}
                </Button>
              )}
              {outstandingToIssue && (
                <Button size="sm" variant="outline" onClick={openIssue}>
                  <PackageMinus className="size-4" />
                  Issue materials
                </Button>
              )}
              {hasFg && remaining > 1e-6 && (
                <Button size="sm" variant="outline" onClick={openReceive}>
                  <PackageCheck className="size-4" />
                  Receive issued (from WIP)
                </Button>
              )}
              <span className="text-xs text-muted-foreground">
                Only needed if you issue components before production.
              </span>
            </div>
          )}
        </div>
      )}

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
          <CardTitle className="text-sm">Required Materials</CardTitle>
          {canWrite && canProduce && unusedIssued && (
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                disabled={returnMat.isPending}
                onClick={returnAllUnused}
              >
                <PackagePlus className="size-4" />
                {returnMat.isPending
                  ? "Returning…"
                  : `Return all unused (${fmtQty(unusedTotal)})`}
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => openMatAction("return")}
              >
                Return some
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="text-destructive"
                onClick={() => openMatAction("scrap")}
              >
                Scrap
              </Button>
            </div>
          )}
        </CardHeader>
        {canProduce && unusedIssued && (
          <div className="mx-6 -mt-1 mb-3 flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-300">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" />
            <span>
              <strong>{fmtQty(unusedTotal)} {w.uom}</strong> of issued material
              hasn&apos;t been used. Return it to the store so it goes back into
              available stock — if you complete the order first, it&apos;s booked
              as consumed.
            </span>
          </div>
        )}
        <CardContent className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-y text-left text-xs text-muted-foreground">
                <th className="p-3 font-medium">Item</th>
                <th className="p-3 font-medium">Source</th>
                <th className="p-3 text-right font-medium">Required</th>
                <th className="p-3 text-right font-medium">Available</th>
                <th className="p-3 text-right font-medium">Allocated</th>
                <th className="p-3 text-right font-medium">Issued</th>
                <th className="p-3 text-right font-medium">Consumed</th>
                <th className="p-3 text-right font-medium">Returned</th>
                <th className="p-3 text-right font-medium">Scrap</th>
                <th className="p-3 text-right font-medium">Rate</th>
              </tr>
            </thead>
            <tbody>
              {w.items.map((it) => {
                const fullyIssued =
                  round6(it.requiredQty - it.issuedQty) <= 1e-6;
                return (
                  <tr key={it.id} className="border-b last:border-0">
                    <td className="p-3">
                      <Link
                        href={`/stock/items/${it.itemId}`}
                        className="font-mono text-xs font-medium text-primary hover:underline"
                      >
                        {it.itemCode}
                      </Link>
                      <span className="ml-2 text-muted-foreground">
                        {it.itemName}
                      </span>
                    </td>
                    <td className="p-3 text-xs text-muted-foreground">
                      {it.warehouse ?? "—"}
                    </td>
                    <td className="p-3 text-right tabular-nums">
                      {fmtQty(it.requiredQty)}
                    </td>
                    <td className="p-3 text-right tabular-nums">
                      {(() => {
                        const short = shortById.get(it.id) ?? 0;
                        return short > 1e-6 ? (
                          <>
                            <div className="font-semibold text-rose-600 dark:text-rose-400">
                              {fmtQty(it.available)}
                            </div>
                            <div className="text-[11px] font-normal text-rose-600 dark:text-rose-400">
                              short by {fmtQty(short)}
                            </div>
                          </>
                        ) : (
                          <span className="text-muted-foreground">
                            {fmtQty(it.available)}
                          </span>
                        );
                      })()}
                    </td>
                    <td className="p-3 text-right tabular-nums text-amber-600 dark:text-amber-400">
                      {it.reservedQty > 1e-6 ? fmtQty(it.reservedQty) : "—"}
                    </td>
                    <td
                      className={`p-3 text-right tabular-nums ${fullyIssued ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground"}`}
                    >
                      {fmtQty(it.issuedQty)}
                    </td>
                    <td className="p-3 text-right tabular-nums">
                      {fmtQty(it.consumedQty)}
                    </td>
                    <td className="p-3 text-right tabular-nums text-muted-foreground">
                      {it.returnedQty > 1e-6 ? fmtQty(it.returnedQty) : "—"}
                    </td>
                    <td className="p-3 text-right tabular-nums text-muted-foreground">
                      {it.scrapQty > 1e-6 ? (
                        <span className="text-red-600 dark:text-red-400">
                          {fmtQty(it.scrapQty)}
                        </span>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="p-3 text-right tabular-nums">
                      {fmtRate(it.rate)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Return / Scrap unused issued material */}
      <Dialog open={!!matAction} onOpenChange={(o) => !o && setMatAction(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {matAction === "scrap"
                ? "Scrap issued material"
                : "Return issued material to stores"}
            </DialogTitle>
            <DialogDescription>
              {matAction === "scrap"
                ? "Record issued-but-unused material as scrapped/lost."
                : "Post unused issued material back into the source warehouse."}
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-72 space-y-2 overflow-y-auto">
            {w.items
              .filter(
                (it) =>
                  round6(
                    it.issuedQty -
                      it.consumedQty -
                      it.returnedQty -
                      it.scrapQty,
                  ) > 1e-6,
              )
              .map((it) => {
                const unused = round6(
                  it.issuedQty - it.consumedQty - it.returnedQty - it.scrapQty,
                );
                return (
                  <div
                    key={it.id}
                    className="flex items-center gap-3 rounded border p-2"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-mono text-xs">{it.itemCode}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {it.itemName} · {fmtQty(unused)} unused
                      </p>
                    </div>
                    <Input
                      type="number"
                      step="any"
                      min="0"
                      max={unused}
                      className="w-28"
                      value={matQtys[it.itemId] ?? 0}
                      onChange={(e) =>
                        setMatQtys((q) => ({
                          ...q,
                          [it.itemId]: Number(e.target.value) || 0,
                        }))
                      }
                    />
                  </div>
                );
              })}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setMatAction(null)}>
              Cancel
            </Button>
            <Button
              disabled={returnMat.isPending || scrapMat.isPending}
              onClick={submitMatAction}
            >
              {matAction === "scrap" ? "Scrap" : "Return"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {w.stockEntries.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Production history</CardTitle>
            <p className="text-xs text-muted-foreground">
              Past stock movements this work order made — materials consumed and
              finished goods produced.
            </p>
          </CardHeader>
          <CardContent className="p-0">
            <ul className="divide-y">
              {w.stockEntries.map((se) => (
                <li key={se.id} className="px-4 py-3 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="flex items-center gap-2">
                      <span className="font-medium">{SE_PURPOSE[se.purpose] ?? se.purpose}</span>
                      <span className="font-mono text-[11px] text-muted-foreground">{se.name}</span>
                      <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                        {se.status}
                      </span>
                    </span>
                    <span className="flex items-center gap-2 text-xs text-muted-foreground">
                      {fmtDateTime(se.postingAt)}
                      <Link
                        href={`/stock/stock-entry/${se.id}`}
                        className="inline-flex items-center gap-0.5 text-primary hover:underline"
                      >
                        See in Stock Trade →
                      </Link>
                    </span>
                  </div>
                  {(se.lines?.length ?? 0) > 0 && (
                    <ul className="mt-1.5 space-y-0.5">
                      {(se.lines ?? []).map((l, i) => (
                        <li key={i} className="flex items-center gap-2 text-xs">
                          <span className="font-mono text-muted-foreground">{l.itemCode}</span>
                          <span className="truncate">{l.itemName}</span>
                          {l.isFinished && (
                            <span className="rounded bg-emerald-100 px-1 text-[10px] font-medium text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                              finished
                            </span>
                          )}
                          <span className="ml-auto tabular-nums">{fmtQty(l.qty)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {/* Issue materials dialog */}
      <Dialog open={issueOpen} onOpenChange={setIssueOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Issue materials to production</DialogTitle>
            <DialogDescription>
              Posts a Material Issue, drawing each component from its own
              warehouse. Edit quantities to issue less than the full outstanding
              requirement.
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-72 space-y-2 overflow-y-auto">
            {w.items
              .filter((it) => round6(it.requiredQty - it.issuedQty) > 1e-6)
              .map((it) => {
                const out = round6(it.requiredQty - it.issuedQty);
                return (
                  <div
                    key={it.id}
                    className="flex items-center gap-3 rounded border p-2"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-mono text-xs">{it.itemCode}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {it.itemName} · {fmtQty(out)} outstanding
                      </p>
                    </div>
                    <Input
                      type="number"
                      step="any"
                      min="0"
                      max={out}
                      className="w-28"
                      value={issueQtys[it.itemId] ?? 0}
                      onChange={(e) =>
                        setIssueQtys((p) => ({
                          ...p,
                          [it.itemId]:
                            e.target.value === "" ? 0 : Number(e.target.value),
                        }))
                      }
                    />
                  </div>
                );
              })}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIssueOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={issue.isPending}
              onClick={() => {
                const lines = Object.entries(issueQtys)
                  .map(([itemId, qty]) => ({ itemId, qty: Number(qty) }))
                  .filter((l) => l.qty > 0);
                if (!lines.length) return;
                issue.mutate(
                  { id: w.id, lines },
                  { onSuccess: () => setIssueOpen(false) },
                );
              }}
            >
              {issue.isPending ? "Issuing…" : "Issue"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Receive FG dialog */}
      <Dialog open={receiveOpen} onOpenChange={setReceiveOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Quality inspection &amp; finished-goods receipt</DialogTitle>
            <DialogDescription>
              Accepted units enter {w.fgWarehouse} (valued from WIP); rejected
              units are scrapped and recorded, not stocked. {fmtQty(remaining)}{" "}
              {w.uom} remaining.
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="receive-qty" className="text-emerald-700">
                Accepted (passed QC)
              </Label>
              <Input
                id="receive-qty"
                type="number"
                step="any"
                min="0"
                max={remaining}
                value={receiveQty}
                onChange={(e) =>
                  setReceiveQty(e.target.value === "" ? 0 : Number(e.target.value))
                }
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="reject-qty" className="text-red-700">
                Rejected (failed QC)
              </Label>
              <Input
                id="reject-qty"
                type="number"
                step="any"
                min="0"
                value={rejectQty}
                onChange={(e) =>
                  setRejectQty(e.target.value === "" ? 0 : Number(e.target.value))
                }
              />
            </div>
          </div>
          {unusedIssued && receiveQty >= remaining - 1e-6 && receiveQty > 0 && (
            <div className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-300">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" />
              <span>
                This completes the order with{" "}
                <strong>{fmtQty(unusedTotal)} {w.uom}</strong> of unused material
                — it&apos;ll be booked as consumed. Return it to the store first
                if production didn&apos;t use it.
              </span>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setReceiveOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={
                receive.isPending ||
                receiveQty > remaining + 1e-6 ||
                !(receiveQty > 0 || rejectQty > 0)
              }
              onClick={() =>
                receive.mutate(
                  { id: w.id, qty: receiveQty || undefined, rejectedQty: rejectQty || undefined },
                  { onSuccess: () => setReceiveOpen(false) },
                )
              }
            >
              {receive.isPending ? "Posting…" : "Record inspection"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Record production — the one simple action. Consumes the materials for
          the units made (straight from the store) and stocks the good ones;
          damaged units are recorded, not stocked. */}
      <Dialog open={finishOpen} onOpenChange={setFinishOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Record production</DialogTitle>
            <DialogDescription>
              {fmtQty(remaining)} {w.uom} still to make. Pick what happened on
              this run — good units, or units that came out damaged.
            </DialogDescription>
          </DialogHeader>

          <Tabs value={prodTab} onValueChange={(v) => setProdTab(v as "good" | "damaged")}>
            <TabsList className="w-full">
              <TabsTrigger value="good" className="flex-1">Good units</TabsTrigger>
              <TabsTrigger value="damaged" className="flex-1">Damaged</TabsTrigger>
            </TabsList>

            {/* ---- Good units: stock them to finished goods ---- */}
            <TabsContent value="good" className="mt-4 space-y-3">
              <div className="space-y-2">
                <Label htmlFor="finish-qty" className="text-emerald-700 dark:text-emerald-400">
                  Good units made
                </Label>
                <Input
                  id="finish-qty"
                  type="number"
                  step="any"
                  min="0"
                  max={remaining}
                  value={finishQty}
                  onChange={(e) =>
                    setFinishQty(e.target.value === "" ? 0 : Number(e.target.value))
                  }
                />
                <p className="text-xs text-muted-foreground">
                  Components are taken from their own warehouse automatically;
                  good units go to <span className="font-medium">{w.fgWarehouse}</span>.
                </p>
              </div>
              {finishQty > 0 && finishQty < remaining - 1e-6 && (
                <p className="text-xs text-muted-foreground">
                  Made fewer than planned? That&apos;s fine — the material for the{" "}
                  {fmtQty(round6(remaining - finishQty))} unmade {w.uom} just stays
                  in the store. Nothing to return.
                </p>
              )}
              {finishQty > maxBuildable + 1e-6 && (
                <p className="rounded-md border border-rose-300 bg-rose-50 px-2.5 py-2 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
                  Not enough stock for {fmtQty(finishQty)} {w.uom} —{" "}
                  {maxBuildable > 0
                    ? `you can make at most ${fmtQty(maxBuildable)} right now.`
                    : "no component stock available."}{" "}
                  {shortItems.length > 0 &&
                    `Short: ${shortItems.map((x) => `${x.it.itemCode} by ${fmtQty(x.short)}`).join(", ")}.`}
                </p>
              )}
              <DialogFooter>
                <Button variant="outline" onClick={() => setFinishOpen(false)}>
                  Cancel
                </Button>
                <Button
                  disabled={
                    finish.isPending ||
                    !(finishQty > 0) ||
                    finishQty > remaining + 1e-6 ||
                    finishQty > maxBuildable + 1e-6
                  }
                  onClick={() =>
                    finish.mutate(
                      { id: w.id, qty: finishQty },
                      { onSuccess: () => setFinishOpen(false) },
                    )
                  }
                >
                  {finish.isPending ? "Posting…" : "Record good units"}
                </Button>
              </DialogFooter>
            </TabsContent>

            {/* ---- Damaged: report elsewhere OR scrap on this WO ---- */}
            <TabsContent value="damaged" className="mt-4 space-y-3">
              <div className="space-y-2">
                <Label htmlFor="dmg-qty" className="text-red-700 dark:text-red-400">
                  How many came out damaged?
                </Label>
                <Input
                  id="dmg-qty"
                  type="number"
                  step="any"
                  min="0"
                  value={dmgQty}
                  onChange={(e) =>
                    setDmgQty(e.target.value === "" ? 0 : Number(e.target.value))
                  }
                />
              </div>

              {/* Option 1 — raise a return / replacement, with a link back to
                  this work order. Does NOT count against this WO. */}
              <div className="rounded-lg border p-3">
                <p className="text-sm font-medium">Raise a return / replacement (recommended)</p>
                <p className="mb-2 text-xs text-muted-foreground">
                  Handle it in the returns flow — carries a reference back to this
                  work order. Nothing is scrapped against the WO here.
                </p>
                {dmgQty > 0 ? (
                  <Button asChild size="sm" variant="outline">
                    <Link href={returnHref(dmgQty)}>Return / replacement →</Link>
                  </Button>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    Enter a damaged quantity above to continue.
                  </p>
                )}
              </div>

              {/* Option 2 — scrap it right here (logged as rejected output). */}
              <div className="rounded-lg border p-3">
                <p className="text-sm font-medium">Scrap on this work order</p>
                <p className="mb-2 text-xs text-muted-foreground">
                  Log {dmgQty > 0 ? fmtQty(dmgQty) : "the"} {w.uom} as rejected
                  output — counts toward the order (completing it if these are the
                  last units) and the reject rate; not stocked.
                </p>
                {dmgQty > remaining + 1e-6 && (
                  <p className="mb-2 text-xs text-rose-600 dark:text-rose-400">
                    Only {fmtQty(remaining)} {w.uom} left on this work order.
                  </p>
                )}
                <Button
                  size="sm"
                  variant="destructive"
                  disabled={finish.isPending || !(dmgQty > 0) || dmgQty > remaining + 1e-6}
                  onClick={() =>
                    finish.mutate(
                      { id: w.id, qty: 0, rejectedQty: dmgQty },
                      { onSuccess: () => setFinishOpen(false) },
                    )
                  }
                >
                  {finish.isPending ? "Posting…" : `Scrap ${dmgQty > 0 ? fmtQty(dmgQty) : ""} ${w.uom}`}
                </Button>
              </div>

              <DialogFooter>
                <Button variant="outline" onClick={() => setFinishOpen(false)}>
                  Close
                </Button>
              </DialogFooter>
            </TabsContent>
          </Tabs>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        title={<>Cancel {w.name}?</>}
        description={<>This marks the work order cancelled and releases any reserved
              components. Only allowed before any units are produced.</>}
        confirmLabel="Cancel Work Order"
        onConfirm={async () => {
          await cancel.mutateAsync(w.id);
        }}
      />
    </div>
  );
}
