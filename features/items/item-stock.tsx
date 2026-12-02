"use client";

import { useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { BookmarkCheck, ShieldAlert, Warehouse } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useCanWrite } from "@/components/session-context";
import { cn } from "@/lib/utils";
import { fmtMoney, fmtQty } from "@/lib/format";
import {
  useCreateReservation,
  useReleaseReservation,
} from "@/features/reservations/queries";
import {
  HOLDABLE_STATUSES,
  STOCK_STATUS_LABELS,
  type HoldableStatus,
} from "@/features/stock-status/schema";
import {
  useItemStock,
  useItemReservations,
  useItemHolds,
  useHoldItemStock,
  useReleaseItemHold,
} from "./queries";

export function ItemStock({ itemId }: { itemId: string }) {
  const canWrite = useCanWrite("stock");
  const qc = useQueryClient();
  const { data, isLoading } = useItemStock(itemId);
  const { data: holds = [] } = useItemReservations(itemId);
  const { data: statusHolds = [] } = useItemHolds(itemId);
  const reserve = useCreateReservation();
  const release = useReleaseReservation();
  const hold = useHoldItemStock(itemId);
  const releaseHoldQty = useReleaseItemHold(itemId);

  const [open, setOpen] = useState(false);
  const [warehouseId, setWarehouseId] = useState("");
  const [qty, setQty] = useState(1);
  const [error, setError] = useState<string | null>(null);

  const [holdOpen, setHoldOpen] = useState(false);
  const [holdWh, setHoldWh] = useState("");
  const [holdStatus, setHoldStatus] = useState<HoldableStatus>("BLOCKED");
  const [holdQty, setHoldQty] = useState(1);
  const [holdReason, setHoldReason] = useState("");
  const [holdError, setHoldError] = useState<string | null>(null);

  if (isLoading) return <Skeleton className="h-32 w-full" />;

  const rows = data ?? [];
  const reservable = rows.filter((r) => r.available > 0);
  const totals = rows.reduce(
    (t, r) => ({
      onHand: t.onHand + r.onHand,
      reserved: t.reserved + r.reserved,
      held: t.held + r.held,
      available: t.available + r.available,
      stockValue: t.stockValue + r.stockValue,
    }),
    { onHand: 0, reserved: 0, held: 0, available: 0, stockValue: 0 },
  );

  function openHold() {
    setHoldError(null);
    setHoldWh(reservable[0]?.warehouseId ?? "");
    setHoldStatus("BLOCKED");
    setHoldQty(1);
    setHoldReason("");
    setHoldOpen(true);
  }

  async function submitHold() {
    setHoldError(null);
    try {
      await hold.mutateAsync({
        warehouseId: holdWh,
        status: holdStatus,
        qty: Number(holdQty),
        reason: holdReason || null,
      });
      qc.invalidateQueries({ queryKey: ["items"] });
      setHoldOpen(false);
    } catch (e) {
      setHoldError(e instanceof Error ? e.message : "Hold failed");
    }
  }

  const pickedHold = reservable.find((r) => r.warehouseId === holdWh);

  function openReserve() {
    setError(null);
    setWarehouseId(reservable[0]?.warehouseId ?? "");
    setQty(1);
    setOpen(true);
  }

  async function submit() {
    setError(null);
    try {
      await reserve.mutateAsync({
        itemId,
        warehouseId,
        qty: Number(qty),
        referenceType: "Manual",
      });
      qc.invalidateQueries({ queryKey: ["items"] });
      qc.invalidateQueries({ queryKey: ["reservations"] });
      setOpen(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Reservation failed");
    }
  }

  function releaseHold(id: string) {
    release.mutate(id, {
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: ["items"] });
        qc.invalidateQueries({ queryKey: ["reservations"] });
      },
    });
  }

  const picked = reservable.find((r) => r.warehouseId === warehouseId);

  return (
    <Card>
      <CardHeader className="flex items-center justify-between gap-2 space-y-0">
        <CardTitle className="flex items-center gap-2 text-sm">
          <Warehouse className="size-4 text-muted-foreground" />
          Stock positions {rows.length ? `(${rows.length})` : ""}
        </CardTitle>
        {canWrite && reservable.length > 0 && (
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" onClick={openHold}>
              <ShieldAlert className="size-4" />
              Hold
            </Button>
            <Button size="sm" variant="outline" onClick={openReserve}>
              <BookmarkCheck className="size-4" />
              Reserve
            </Button>
          </div>
        )}
      </CardHeader>
      <CardContent className="overflow-x-auto p-0">
        {rows.length === 0 ? (
          <p className="px-4 pb-4 text-sm text-muted-foreground">
            No stock on hand in any warehouse.
          </p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-y text-left text-xs text-muted-foreground">
                <th className="p-3 font-medium">Warehouse</th>
                <th className="p-3 text-right font-medium">On hand</th>
                <th className="p-3 text-right font-medium">Reserved</th>
                <th className="p-3 text-right font-medium">Held</th>
                <th className="p-3 text-right font-medium">Available</th>
                <th className="p-3 text-right font-medium">Ordered</th>
                <th className="p-3 text-right font-medium">Projected</th>
                <th className="p-3 text-right font-medium">Value</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.warehouseId} className="border-b last:border-0">
                  <td className="p-3">
                    <Link
                      href={`/stock/warehouses/${r.warehouseId}`}
                      className="text-primary hover:underline"
                    >
                      {r.warehouse}
                    </Link>
                  </td>
                  <td className="p-3 text-right tabular-nums">
                    {fmtQty(r.onHand)}
                  </td>
                  <td
                    className={cn(
                      "p-3 text-right tabular-nums",
                      r.reserved > 0
                        ? "text-amber-600 dark:text-amber-400"
                        : "text-muted-foreground",
                    )}
                  >
                    {r.reserved > 0 ? fmtQty(r.reserved) : "—"}
                  </td>
                  <td
                    className={cn(
                      "p-3 text-right tabular-nums",
                      r.held > 0
                        ? "text-rose-600 dark:text-rose-400"
                        : "text-muted-foreground",
                    )}
                  >
                    {r.held > 0 ? fmtQty(r.held) : "—"}
                  </td>
                  <td
                    className={cn(
                      "p-3 text-right font-medium tabular-nums",
                      r.available <= 0 && "text-muted-foreground",
                    )}
                  >
                    {fmtQty(r.available)}
                  </td>
                  <td className="p-3 text-right tabular-nums text-muted-foreground">
                    {r.ordered > 0 ? fmtQty(r.ordered) : "—"}
                  </td>
                  <td className="p-3 text-right tabular-nums">
                    {fmtQty(r.projected)}
                  </td>
                  <td className="p-3 text-right tabular-nums">
                    {fmtMoney(r.stockValue)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t font-medium">
                <td className="p-3 text-right">Total</td>
                <td className="p-3 text-right tabular-nums">
                  {fmtQty(totals.onHand)}
                </td>
                <td className="p-3 text-right tabular-nums">
                  {totals.reserved > 0 ? fmtQty(totals.reserved) : "—"}
                </td>
                <td className="p-3 text-right tabular-nums">
                  {totals.held > 0 ? fmtQty(totals.held) : "—"}
                </td>
                <td className="p-3 text-right tabular-nums">
                  {fmtQty(totals.available)}
                </td>
                <td className="p-3" />
                <td className="p-3" />
                <td className="p-3 text-right tabular-nums">
                  {fmtMoney(totals.stockValue)}
                </td>
              </tr>
            </tfoot>
          </table>
        )}
      </CardContent>

      {holds.length > 0 && (
        <CardContent className="border-t pt-4">
          <p className="mb-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">
            Active holds
          </p>
          <ul className="divide-y rounded-lg border">
            {holds.map((h) => (
              <li
                key={h.id}
                className="flex items-center gap-2 px-3 py-2 text-sm"
              >
                <span className="font-medium tabular-nums">{fmtQty(h.qty)}</span>
                <span className="text-muted-foreground">in {h.warehouse}</span>
                <span className="rounded bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">
                  {h.referenceType ?? "Manual"}
                  {h.referenceNo ? ` · ${h.referenceNo}` : ""}
                </span>
                {canWrite && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="ml-auto h-7 text-xs"
                    disabled={release.isPending}
                    onClick={() => releaseHold(h.id)}
                  >
                    Release
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </CardContent>
      )}

      {statusHolds.length > 0 && (
        <CardContent className="border-t pt-4">
          <p className="mb-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">
            Status holds
          </p>
          <ul className="divide-y rounded-lg border">
            {statusHolds.map((h) => (
              <li
                key={h.id}
                className="flex items-center gap-2 px-3 py-2 text-sm"
              >
                <span className="font-medium tabular-nums">{fmtQty(h.qty)}</span>
                <span className="text-muted-foreground">in {h.warehouse}</span>
                <span className="rounded bg-rose-500/15 px-1.5 py-0.5 text-xs text-rose-600 dark:text-rose-400">
                  {STOCK_STATUS_LABELS[h.status]}
                </span>
                {canWrite && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="ml-auto h-7 text-xs"
                    disabled={releaseHoldQty.isPending}
                    onClick={() =>
                      releaseHoldQty.mutate(
                        {
                          warehouseId: h.warehouseId,
                          status: h.status,
                          qty: h.qty,
                        },
                        {
                          onSuccess: () =>
                            qc.invalidateQueries({ queryKey: ["items"] }),
                        },
                      )
                    }
                  >
                    Release
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </CardContent>
      )}

      <Dialog open={holdOpen} onOpenChange={setHoldOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Hold stock</DialogTitle>
            <DialogDescription>
              Move available stock into a non-available status (quality,
              blocked, damaged, scrap). Held stock stays on hand but can&apos;t
              be reserved or issued until released.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label className="text-xs">Warehouse</Label>
              <Select value={holdWh} onValueChange={setHoldWh}>
                <SelectTrigger className="mt-1">
                  <SelectValue placeholder="Select…" />
                </SelectTrigger>
                <SelectContent>
                  {reservable.map((r) => (
                    <SelectItem key={r.warehouseId} value={r.warehouseId}>
                      {r.warehouse} · {fmtQty(r.available)} available
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">Status</Label>
              <Select
                value={holdStatus}
                onValueChange={(v) => setHoldStatus(v as HoldableStatus)}
              >
                <SelectTrigger className="mt-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {HOLDABLE_STATUSES.map((s) => (
                    <SelectItem key={s} value={s}>
                      {STOCK_STATUS_LABELS[s]}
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
                max={pickedHold?.available}
                className="mt-1"
                value={holdQty}
                onChange={(e) =>
                  setHoldQty(e.target.value === "" ? 0 : Number(e.target.value))
                }
              />
              {pickedHold && (
                <p className="mt-1 text-xs text-muted-foreground">
                  {fmtQty(pickedHold.available)} available in{" "}
                  {pickedHold.warehouse}.
                </p>
              )}
            </div>
            <div>
              <Label className="text-xs">Reason (optional)</Label>
              <Input
                className="mt-1"
                value={holdReason}
                onChange={(e) => setHoldReason(e.target.value)}
                placeholder="e.g. failed inspection"
              />
            </div>
            {holdError && (
              <p className="rounded-md border border-red-300 bg-red-50 p-2.5 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">
                {holdError}
              </p>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setHoldOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={!holdWh || !(holdQty > 0) || hold.isPending}
              onClick={submitHold}
            >
              {hold.isPending ? "Holding…" : "Hold"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Reserve stock</DialogTitle>
            <DialogDescription>
              Place a manual hold so this quantity isn&apos;t sold or issued
              elsewhere.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label className="text-xs">Warehouse</Label>
              <Select value={warehouseId} onValueChange={setWarehouseId}>
                <SelectTrigger className="mt-1">
                  <SelectValue placeholder="Select…" />
                </SelectTrigger>
                <SelectContent>
                  {reservable.map((r) => (
                    <SelectItem key={r.warehouseId} value={r.warehouseId}>
                      {r.warehouse} · {fmtQty(r.available)} available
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
                max={picked?.available}
                className="mt-1"
                value={qty}
                onChange={(e) =>
                  setQty(e.target.value === "" ? 0 : Number(e.target.value))
                }
              />
              {picked && (
                <p className="mt-1 text-xs text-muted-foreground">
                  {fmtQty(picked.available)} available in {picked.warehouse}.
                </p>
              )}
            </div>
            {error && (
              <p className="rounded-md border border-red-300 bg-red-50 p-2.5 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">
                {error}
              </p>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={!warehouseId || !(qty > 0) || reserve.isPending}
              onClick={submit}
            >
              {reserve.isPending ? "Reserving…" : "Reserve"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
