"use client";

import { useState } from "react";
import { Plus, Star, Trash2, PackagePlus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Combobox } from "@/components/ui/combobox";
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
import { fmtMoney } from "@/lib/format";
import { useItemOptions, useCreateItem } from "@/features/items/queries";
import { emptyItem } from "@/features/items/schema";
import {
  useSupplierItems,
  useSupplierPerformance,
  useAddSupplierItem,
  useRemoveSupplierItem,
} from "./queries";

function numOrNull(v: string) {
  return v === "" ? null : Number(v);
}

export function SuppliedItemsCard({ supplierId }: { supplierId: string }) {
  const canWrite = useCanWrite("buying");
  const { data: rows = [] } = useSupplierItems(supplierId);
  // Items a supplier supplies are purchasable items.
  const { data: itemOptions = [] } = useItemOptions("purchase");
  const add = useAddSupplierItem();
  const remove = useRemoveSupplierItem();
  const createItem = useCreateItem();

  const [itemId, setItemId] = useState("");
  const [sku, setSku] = useState("");
  const [lead, setLead] = useState<number | null>(null);
  const [price, setPrice] = useState<number | null>(null);

  // Inline "create a brand-new item" shortcut (adds it to the item master, then
  // maps it to this supplier in one go — so you don't leave the page).
  const [showNew, setShowNew] = useState(false);
  const [newName, setNewName] = useState("");
  const [newCode, setNewCode] = useState("");
  const [newUom, setNewUom] = useState("Nos");

  async function createAndMap() {
    if (!newName.trim()) {
      toast.error("Item name is required");
      return;
    }
    try {
      const item = await createItem.mutateAsync({
        ...emptyItem,
        itemName: newName.trim(),
        itemCode: newCode.trim(),
        stockUom: newUom.trim() || "Nos",
      });
      await add.mutateAsync({
        id: supplierId,
        values: {
          itemId: item.id,
          supplierSku: sku,
          leadTimeDays: lead,
          purchasePrice: price,
          preferred: false,
        },
      });
      setShowNew(false);
      setNewName("");
      setNewCode("");
      setNewUom("Nos");
      setSku("");
      setLead(null);
      setPrice(null);
    } catch {
      /* hooks surface their own error toasts */
    }
  }

  const mappedIds = new Set(rows.map((r) => r.itemId));
  const options = itemOptions
    .filter((o) => !mappedIds.has(o.id))
    .map((o) => ({ value: o.id, label: `${o.itemCode} — ${o.itemName}` }));

  function submit() {
    if (!itemId) return;
    add.mutate(
      {
        id: supplierId,
        values: {
          itemId,
          supplierSku: sku,
          leadTimeDays: lead,
          purchasePrice: price,
          preferred: false,
        },
      },
      {
        onSuccess: () => {
          setItemId("");
          setSku("");
          setLead(null);
          setPrice(null);
        },
      },
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm">Supplied Items</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-y text-left text-xs text-muted-foreground">
              <th className="p-3 font-medium">Item</th>
              <th className="p-3 font-medium">Supplier SKU</th>
              <th className="p-3 text-right font-medium">Lead time</th>
              <th className="p-3 text-right font-medium">Price</th>
              <th className="w-10 p-3" />
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-b last:border-0">
                <td className="p-3">
                  <span className="font-mono text-xs">{r.itemCode}</span>
                  <span className="ml-2 text-muted-foreground">
                    {r.itemName}
                  </span>
                  {r.preferred && (
                    <Star className="ml-1 inline size-3 fill-amber-400 text-amber-400" />
                  )}
                </td>
                <td className="p-3">
                  {r.supplierSku ?? (
                    <span className="text-muted-foreground">—</span>
                  )}
                </td>
                <td className="p-3 text-right tabular-nums">
                  {r.leadTimeDays != null ? `${r.leadTimeDays} d` : "—"}
                </td>
                <td className="p-3 text-right tabular-nums">
                  {r.purchasePrice != null ? fmtMoney(r.purchasePrice) : "—"}
                </td>
                <td className="p-3 text-right">
                  {canWrite && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-8"
                      disabled={remove.isPending}
                      onClick={() =>
                        remove.mutate({ id: supplierId, mapId: r.id })
                      }
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  )}
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td
                  colSpan={5}
                  className="p-4 text-center text-muted-foreground"
                >
                  No items mapped yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>

        {canWrite && (
          <div className="flex flex-wrap items-end gap-2 p-3">
            <div className="min-w-56 flex-1">
              <Combobox
                options={options}
                value={itemId}
                onChange={setItemId}
                placeholder="Add an item…"
                searchPlaceholder="Search items…"
              />
            </div>
            <Input
              className="w-32"
              placeholder="Supplier SKU"
              value={sku}
              onChange={(e) => setSku(e.target.value)}
            />
            <Input
              className="w-24"
              type="number"
              min="0"
              placeholder="Lead d"
              value={lead ?? ""}
              onChange={(e) => setLead(numOrNull(e.target.value))}
            />
            <Input
              className="w-28"
              type="number"
              min="0"
              step="0.01"
              placeholder="Price"
              value={price ?? ""}
              onChange={(e) => setPrice(numOrNull(e.target.value))}
            />
            <Button
              size="sm"
              disabled={!itemId || add.isPending}
              onClick={submit}
            >
              <Plus className="size-4" />
              Add
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setNewName("");
                setNewCode("");
                setNewUom("Nos");
                setShowNew(true);
              }}
            >
              <PackagePlus className="size-4" />
              New item
            </Button>
          </div>
        )}

        <Dialog open={showNew} onOpenChange={setShowNew}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Create a new item</DialogTitle>
              <DialogDescription>
                Adds a new product to the item master and maps it to this supplier.
                Any Supplier SKU / lead time / price typed above is applied to the
                mapping.
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Label className="text-xs">Item name *</Label>
                <Input
                  className="mt-1"
                  placeholder="e.g. Brake Cable 1.2m"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  autoFocus
                />
              </div>
              <div>
                <Label className="text-xs">Item code</Label>
                <Input
                  className="mt-1"
                  placeholder="blank = auto (ITEM-00042)"
                  value={newCode}
                  onChange={(e) => setNewCode(e.target.value)}
                />
              </div>
              <div>
                <Label className="text-xs">Stock UOM</Label>
                <Input
                  className="mt-1"
                  placeholder="Nos"
                  value={newUom}
                  onChange={(e) => setNewUom(e.target.value)}
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setShowNew(false)}>
                Cancel
              </Button>
              <Button
                disabled={!newName.trim() || createItem.isPending || add.isPending}
                onClick={createAndMap}
              >
                {createItem.isPending || add.isPending
                  ? "Creating…"
                  : "Create & map"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </CardContent>
    </Card>
  );
}

function Stat({
  label,
  value,
  hint,
  tone,
}: {
  label: string;
  value: React.ReactNode;
  hint?: string;
  tone?: "ok" | "warn";
}) {
  return (
    <div className="rounded-lg border bg-card p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p
        className={cn(
          "mt-1 text-lg font-semibold tabular-nums",
          tone === "ok" && "text-emerald-600",
          tone === "warn" && "text-amber-600",
        )}
      >
        {value}
      </p>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function SupplierPerformanceCard({ supplierId }: { supplierId: string }) {
  const { data: p } = useSupplierPerformance(supplierId);
  if (!p) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm">Performance</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label="Purchase orders"
          value={p.totalOrders}
          hint={`${p.openOrders} open`}
        />
        <Stat label="Purchase value" value={fmtMoney(p.purchaseValue)} />
        <Stat
          label="On-time delivery"
          value={p.onTimePct != null ? `${p.onTimePct}%` : "—"}
          hint={
            p.onTimePct != null
              ? `${p.onTime} on time · ${p.delayed} late`
              : "no dated receipts yet"
          }
          tone={
            p.onTimePct == null
              ? undefined
              : p.onTimePct >= 80
                ? "ok"
                : "warn"
          }
        />
        <Stat
          label="Avg delay"
          value={`${p.avgDelayDays} d`}
          hint={`${p.receiptCount} receipt(s)`}
        />
        <Stat
          label="Rejection rate"
          value={p.rejectionRate != null ? `${p.rejectionRate}%` : "—"}
          hint={p.rejectionRate != null ? "QC rejects / inspected" : "no receipts yet"}
          tone={
            p.rejectionRate == null
              ? undefined
              : p.rejectionRate > 5
                ? "warn"
                : "ok"
          }
        />
        <Stat
          label="Last order"
          value={
            p.lastOrderAt
              ? new Date(p.lastOrderAt).toLocaleDateString()
              : "—"
          }
        />
      </CardContent>
    </Card>
  );
}
