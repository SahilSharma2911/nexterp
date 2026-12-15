"use client";

import { useState } from "react";
import { PackageX, Trash2, Undo2, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Combobox } from "@/components/ui/combobox";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { fmtQty, fmtDateTime } from "@/lib/format";
import { useItemOptions } from "@/features/items/queries";
import { useWarehouseOptions } from "@/features/warehouses/queries";
import {
  DAMAGE_SOURCES,
  DAMAGE_SOURCE_LABELS,
  type DamageSource,
  type RejectionRow,
} from "./schema";
import {
  useRejections,
  useReportDamage,
  useRestoreDamaged,
  useScrapDamaged,
} from "./queries";

const ACTION_STYLE: Record<string, string> = {
  REPORTED:
    "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300",
  SCRAPPED: "bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300",
  RESTORED:
    "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300",
};
const ACTION_LABEL: Record<string, string> = {
  REPORTED: "Reported",
  SCRAPPED: "Scrapped",
  RESTORED: "Restored",
};

export function RejectionsView() {
  const { data } = useRejections();
  const open = data?.open ?? [];
  const events = data?.events ?? [];

  const totalDamaged = open.reduce((s, r) => s + r.qty, 0);

  // ---- Report-damage dialog ----
  const { data: items = [] } = useItemOptions();
  const { data: warehouses = [] } = useWarehouseOptions();
  const report = useReportDamage();
  const [reportOpen, setReportOpen] = useState(false);
  const [itemId, setItemId] = useState("");
  const [warehouseId, setWarehouseId] = useState("");
  const [qty, setQty] = useState(1);
  const [source, setSource] = useState<DamageSource>("PRODUCTION");
  const [reason, setReason] = useState("");
  const [reportErr, setReportErr] = useState<string | null>(null);

  function openReport() {
    setItemId("");
    setWarehouseId("");
    setQty(1);
    setSource("PRODUCTION");
    setReason("");
    setReportErr(null);
    setReportOpen(true);
  }
  async function submitReport() {
    setReportErr(null);
    try {
      await report.mutateAsync({ itemId, warehouseId, qty, source, reason });
      setReportOpen(false);
    } catch (e) {
      setReportErr(e instanceof Error ? e.message : "Failed to report damage");
    }
  }

  // ---- Disposition dialog (scrap / restore) ----
  const scrap = useScrapDamaged();
  const restore = useRestoreDamaged();
  const [dispMode, setDispMode] = useState<"scrap" | "restore">("scrap");
  const [dispRow, setDispRow] = useState<RejectionRow | null>(null);
  const [dispQty, setDispQty] = useState(1);
  const [dispReason, setDispReason] = useState("");
  const [dispErr, setDispErr] = useState<string | null>(null);

  function openDisposition(row: RejectionRow, mode: "scrap" | "restore") {
    setDispMode(mode);
    setDispRow(row);
    setDispQty(row.qty);
    setDispReason("");
    setDispErr(null);
  }
  async function submitDisposition() {
    if (!dispRow) return;
    setDispErr(null);
    const mut = dispMode === "scrap" ? scrap : restore;
    try {
      await mut.mutateAsync({
        itemId: dispRow.itemId,
        warehouseId: dispRow.warehouseId,
        qty: dispQty,
        reason: dispReason || null,
      });
      setDispRow(null);
    } catch (e) {
      setDispErr(e instanceof Error ? e.message : "Failed");
    }
  }

  const dispPending = dispMode === "scrap" ? scrap.isPending : restore.isPending;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold">
            <PackageX className="size-5 text-rose-600" /> Rejections / Damage
          </h1>
          <p className="text-sm text-muted-foreground">
            Pull defective stock out of sellable inventory, then scrap it or put
            it back once repaired.
          </p>
        </div>
        <Button onClick={openReport}>
          <AlertTriangle className="size-4" /> Report damage
        </Button>
      </div>

      {/* Awaiting a decision */}
      <Card>
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <CardTitle className="text-sm">
            Awaiting a decision
            {totalDamaged > 0 && (
              <span className="ml-2 text-muted-foreground">
                {fmtQty(totalDamaged)} held across {open.length}{" "}
                {open.length === 1 ? "line" : "lines"}
              </span>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {open.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              Nothing damaged right now — all stock is sellable.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="py-2 pr-3 font-medium">Item</th>
                    <th className="py-2 pr-3 font-medium">Warehouse</th>
                    <th className="py-2 pr-3 text-right font-medium">Damaged</th>
                    <th className="py-2 text-right font-medium">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {open.map((r) => (
                    <tr key={`${r.itemId}:${r.warehouseId}`} className="border-b">
                      <td className="py-2 pr-3">
                        <div className="font-medium">{r.itemName}</div>
                        <div className="text-xs text-muted-foreground">
                          {r.itemCode}
                        </div>
                      </td>
                      <td className="py-2 pr-3">{r.warehouse}</td>
                      <td className="py-2 pr-3 text-right font-semibold tabular-nums text-rose-600">
                        {fmtQty(r.qty)}
                      </td>
                      <td className="py-2 text-right">
                        <div className="flex justify-end gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => openDisposition(r, "restore")}
                          >
                            <Undo2 className="size-4" /> Restore
                          </Button>
                          <Button
                            size="sm"
                            variant="destructive"
                            onClick={() => openDisposition(r, "scrap")}
                          >
                            <Trash2 className="size-4" /> Scrap
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* History */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">History</CardTitle>
        </CardHeader>
        <CardContent>
          {events.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              No damage activity yet.
            </p>
          ) : (
            <ul className="divide-y text-sm">
              {events.map((e) => (
                <li key={e.id} className="flex items-start gap-3 py-2">
                  <span
                    className={
                      "mt-0.5 shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium " +
                      (ACTION_STYLE[e.action] ?? "")
                    }
                  >
                    {ACTION_LABEL[e.action] ?? e.action}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="font-medium">{e.itemName}</span>{" "}
                    <span className="text-xs text-muted-foreground">
                      {e.itemCode} · {e.warehouse}
                    </span>
                    {e.reason && (
                      <span className="block truncate text-xs text-muted-foreground">
                        {e.reason}
                      </span>
                    )}
                    <span className="block text-[11px] text-muted-foreground">
                      {fmtDateTime(e.when)}
                      {e.by ? ` · ${e.by}` : ""}
                    </span>
                  </span>
                  <span className="shrink-0 font-semibold tabular-nums">
                    {fmtQty(e.qty)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* Report-damage dialog */}
      <Dialog open={reportOpen} onOpenChange={setReportOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Report damage</DialogTitle>
            <DialogDescription>
              Marks the quantity as damaged — it leaves sellable stock but stays
              on hand until you scrap or restore it.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label className="text-xs">Item</Label>
              <Combobox
                options={items.map((it) => ({
                  value: it.id,
                  label: `${it.itemCode} — ${it.itemName}`,
                }))}
                value={itemId}
                onChange={setItemId}
                placeholder="Select an item…"
                searchPlaceholder="Search items…"
              />
            </div>
            <div>
              <Label className="text-xs">Warehouse</Label>
              <Combobox
                options={warehouses.map((w) => ({
                  value: w.id,
                  label: w.warehouseName,
                }))}
                value={warehouseId}
                onChange={setWarehouseId}
                placeholder="Where it is now…"
                searchPlaceholder="Search warehouses…"
              />
            </div>
            <div>
              <Label className="text-xs">Where was it found?</Label>
              <Select
                value={source}
                onValueChange={(v) => setSource(v as DamageSource)}
              >
                <SelectTrigger className="mt-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {DAMAGE_SOURCES.map((s) => (
                    <SelectItem key={s} value={s}>
                      {DAMAGE_SOURCE_LABELS[s]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">Quantity</Label>
              <Input
                type="number"
                min="0"
                step="0.001"
                className="mt-1"
                value={qty}
                onChange={(e) =>
                  setQty(e.target.value === "" ? 0 : Number(e.target.value))
                }
              />
            </div>
            <div>
              <Label className="text-xs">What&apos;s wrong?</Label>
              <Input
                className="mt-1"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. casing cracked on the line"
              />
            </div>
            {reportErr && (
              <p className="rounded-md border border-red-300 bg-red-50 p-2.5 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">
                {reportErr}
              </p>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setReportOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={
                !itemId ||
                !warehouseId ||
                !(qty > 0) ||
                !reason.trim() ||
                report.isPending
              }
              onClick={submitReport}
            >
              {report.isPending ? "Saving…" : "Report damage"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Disposition dialog */}
      <Dialog open={!!dispRow} onOpenChange={(o) => !o && setDispRow(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>
              {dispMode === "scrap" ? "Scrap damaged stock" : "Restore to stock"}
            </DialogTitle>
            <DialogDescription>
              {dispMode === "scrap"
                ? "Writes the quantity off inventory for good — it drops off the balance and its value."
                : "Puts the quantity back into available stock (repaired or reported in error)."}
            </DialogDescription>
          </DialogHeader>
          {dispRow && (
            <div className="space-y-3">
              <p className="text-sm">
                <span className="font-medium">{dispRow.itemName}</span> ·{" "}
                {dispRow.warehouse} · {fmtQty(dispRow.qty)} damaged
              </p>
              <div>
                <Label className="text-xs">Quantity</Label>
                <Input
                  type="number"
                  min="0"
                  step="0.001"
                  max={dispRow.qty}
                  className="mt-1"
                  value={dispQty}
                  onChange={(e) =>
                    setDispQty(
                      e.target.value === "" ? 0 : Number(e.target.value),
                    )
                  }
                />
              </div>
              <div>
                <Label className="text-xs">Reason (optional)</Label>
                <Input
                  className="mt-1"
                  value={dispReason}
                  onChange={(e) => setDispReason(e.target.value)}
                  placeholder={
                    dispMode === "scrap" ? "e.g. beyond repair" : "e.g. repaired"
                  }
                />
              </div>
              {dispErr && (
                <p className="rounded-md border border-red-300 bg-red-50 p-2.5 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">
                  {dispErr}
                </p>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setDispRow(null)}>
              Cancel
            </Button>
            <Button
              variant={dispMode === "scrap" ? "destructive" : "default"}
              disabled={
                !dispRow || !(dispQty > 0) || dispQty > (dispRow?.qty ?? 0) || dispPending
              }
              onClick={submitDisposition}
            >
              {dispPending
                ? "Working…"
                : dispMode === "scrap"
                  ? "Scrap"
                  : "Restore"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
