"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { AlertTriangle, CheckCircle2, History, Save, ClipboardList } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Combobox } from "@/components/ui/combobox";
import { cn } from "@/lib/utils";
import { api } from "@/lib/axios";
import { fmtMoney, fmtQty } from "@/lib/format";
import { useCanWrite } from "@/components/session-context";
import { useBomOptions } from "@/features/bom/queries";
import { useWarehouseOptions } from "@/features/warehouses/queries";
import { useBomRequirement, useSaveMaterialPlanRun } from "./queries";

export function MaterialPlanner() {
  const router = useRouter();
  const canWrite = useCanWrite("manufacturing");
  const { data: boms = [] } = useBomOptions();
  const { data: warehouses = [] } = useWarehouseOptions();
  // Prefill the BOM when arriving from a BOM's "Check stock" link (?bom=…).
  const sp = useSearchParams();
  const [bomId, setBomId] = useState(sp.get("bom") ?? "");
  // Keep the raw input string so the field can be cleared/retyped; the numeric
  // quantity used for the plan is derived (clamped to a whole number ≥ 1).
  const [qtyInput, setQtyInput] = useState("1");
  const qty = Math.max(1, Math.floor(Number(qtyInput) || 1));
  const [warehouseId, setWarehouseId] = useState("");
  const [onlyShort, setOnlyShort] = useState(false);
  const [procuring, setProcuring] = useState(false);

  const { data, isFetching } = useBomRequirement(bomId, qty, warehouseId);
  const save = useSaveMaterialPlanRun();

  // Must-procure → save this plan and hand Purchasing a requisition for the net
  // shortage. The requisition carries the BoM, finished item and target qty, so
  // whoever manages Stock Trade sees exactly what it's for.
  async function procure() {
    if (!data) return;
    setProcuring(true);
    try {
      const run = await save.mutateAsync({
        bomId,
        targetQty: qty,
        warehouseId: warehouseId || undefined,
      });
      const { data: req } = await api.post<{ id: string; name: string; itemCount: number }>(
        `/material-planning/runs/${(run as { id: string }).id}/requisition`,
      );
      toast.success(`Raised ${req.name} → Purchasing`, {
        description: `${req.itemCount} item(s) to procure — for ${data.finishedItemName} (${data.bomName})`,
        action: {
          label: "View",
          onClick: () => router.push(`/buying/purchase-requisition/${req.id}`),
        },
      });
    } catch {
      toast.error("Couldn't raise the purchase request");
    } finally {
      setProcuring(false);
    }
  }

  const lines = data
    ? onlyShort
      ? data.lines.filter((l) => l.shortage > 0)
      : data.lines
    : [];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-end gap-2">
        <Button variant="outline" size="sm" asChild>
          <Link href="/manufacturing/material-planning/runs">
            <History className="size-4" /> Saved plans
          </Link>
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={!data || save.isPending || procuring}
          onClick={() =>
            save.mutate({
              bomId,
              targetQty: qty,
              warehouseId: warehouseId || undefined,
            })
          }
        >
          <Save className="size-4" /> {save.isPending ? "Saving…" : "Save plan"}
        </Button>
        {canWrite && data?.anyNetShortage && (
          <Button size="sm" disabled={procuring} onClick={procure}>
            <ClipboardList className="size-4" />
            {procuring ? "Raising…" : "Raise purchase request"}
          </Button>
        )}
      </div>
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Plan</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="lg:col-span-2">
            <Label className="text-xs">BOM (approved)</Label>
            <Combobox
              className="mt-1"
              options={boms.map((b) => ({
                value: b.id,
                label: `${b.name} · ${b.itemCode} — ${b.itemName}`,
              }))}
              value={bomId}
              onChange={setBomId}
              placeholder="Select an approved BOM…"
              searchPlaceholder="Search BOMs…"
            />
          </div>
          <div>
            <Label htmlFor="qty" className="text-xs">
              Quantity to build
            </Label>
            <Input
              id="qty"
              type="number"
              min="1"
              step="1"
              className="mt-1"
              value={qtyInput}
              onChange={(e) => setQtyInput(e.target.value)}
              onBlur={() => setQtyInput(String(qty))}
            />
          </div>
          <div>
            <Label className="text-xs">Warehouse</Label>
            <Combobox
              className="mt-1"
              options={[
                { value: "", label: "All warehouses" },
                ...warehouses.map((w) => ({ value: w.id, label: w.warehouseName })),
              ]}
              value={warehouseId}
              onChange={setWarehouseId}
              placeholder="All warehouses"
              searchPlaceholder="Search…"
            />
          </div>
        </CardContent>
      </Card>

      {!bomId ? (
        <p className="text-sm text-muted-foreground">
          Pick an approved BOM to see material requirements.
        </p>
      ) : isFetching && !data ? (
        <p className="text-sm text-muted-foreground">Calculating…</p>
      ) : data ? (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-lg border bg-card p-4">
              <p className="text-xs text-muted-foreground">Buildable now</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">
                {fmtQty(data.buildable)}
              </p>
              <p className="text-xs text-muted-foreground">
                {data.finishedItemCode} with current stock
              </p>
            </div>
            <div className="rounded-lg border bg-card p-4">
              <p className="text-xs text-muted-foreground">
                Status for {fmtQty(data.targetQty)} unit(s)
              </p>
              <p
                className={cn(
                  "mt-1 inline-flex items-center gap-1.5 text-lg font-semibold",
                  data.anyNetShortage
                    ? "text-red-600"
                    : data.anyShortage
                      ? "text-amber-600"
                      : "text-emerald-600",
                )}
              >
                {data.anyNetShortage ? (
                  <>
                    <AlertTriangle className="size-5" /> Must procure
                  </>
                ) : data.anyShortage ? (
                  <>
                    <AlertTriangle className="size-5" /> Incoming covers
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="size-5" /> Can build
                  </>
                )}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {data.anyShortage && !data.anyNetShortage
                  ? "short now — open POs cover it"
                  : "from stock available now"}
              </p>
            </div>
            <div className="rounded-lg border bg-card p-4">
              <p className="text-xs text-muted-foreground">To procure</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">
                {fmtMoney(data.totalNetShortageValue)}
              </p>
              <p className="text-xs text-muted-foreground">net of incoming POs</p>
            </div>
          </div>

          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <CardTitle className="text-sm">Material requirements</CardTitle>
              <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <input
                  type="checkbox"
                  checked={onlyShort}
                  onChange={(e) => setOnlyShort(e.target.checked)}
                />
                Only shortages
              </label>
            </CardHeader>
            <CardContent className="overflow-x-auto p-0">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-y text-left text-xs text-muted-foreground">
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
                  {lines.map((l) => {
                    const net = l.perUnit * qty;
                    const wastage = Math.max(0, l.required - net);
                    return (
                    <tr key={l.itemId} className="border-b last:border-0">
                      <td className="p-3">
                        <span className="font-mono text-xs">{l.itemCode}</span>
                        <span className="ml-2 text-muted-foreground">
                          {l.itemName}
                        </span>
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
                      <td
                        className="p-3 text-right tabular-nums"
                        title={`Usable on-hand ${fmtQty(l.eligibleOnHand)}${
                          l.held > 0 ? ` (${fmtQty(l.held)} held)` : ""
                        } − ${fmtQty(l.reserved)} reserved = ${fmtQty(l.available)} committable`}
                      >
                        {fmtQty(l.available)}
                        {l.reserved > 0 && (
                          <span className="block text-[10px] font-normal text-amber-600">
                            −{fmtQty(l.reserved)} reserved
                          </span>
                        )}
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
                      <td className="p-3">
                        <span
                          className={cn(
                            "inline-flex rounded px-1.5 py-0.5 text-xs font-medium",
                            l.suggestedAction === "Purchase"
                              ? "bg-red-500/15 text-red-600 dark:text-red-400"
                              : l.suggestedAction === "Await receipt"
                                ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                                : "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
                          )}
                        >
                          {l.suggestedAction}
                        </span>
                      </td>
                    </tr>
                    );
                  })}
                  {lines.length === 0 && (
                    <tr>
                      <td colSpan={9} className="p-4 text-center text-muted-foreground">
                        {onlyShort ? "No shortages 🎉" : "No components."}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </>
      ) : null}
    </div>
  );
}
