"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useFieldArray, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Plus, Trash2, ScanLine, Camera } from "lucide-react";
import { BarcodeCameraScanner } from "@/components/barcode-scanner";
import { fetchItemByBarcode } from "@/features/items/api";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useItemOptions } from "@/features/items/queries";
import { useWarehouseOptions } from "@/features/warehouses/queries";
import { useSupplierOptions } from "@/features/suppliers/queries";
import { usePurchaseOrderPrefill } from "@/features/purchase-order/queries";
import { fmtMoney } from "@/lib/format";
import {
  emptyPrItem,
  emptyPurchaseReceipt,
  purchaseReceiptFormSchema,
  type PurchaseReceiptFormValues,
} from "./schema";
import {
  usePurchaseReceipt,
  useCreatePurchaseReceipt,
  useUpdatePurchaseReceipt,
} from "./queries";

export function PurchaseReceiptForm({
  receiptId,
  poId,
}: {
  receiptId?: string;
  poId?: string;
}) {
  const router = useRouter();
  const isEdit = !!receiptId;
  const { data: existing } = usePurchaseReceipt(receiptId);
  const { data: prefill } = usePurchaseOrderPrefill(poId);
  // Purchase docs only offer purchasable items.
  const { data: itemOptions = [] } = useItemOptions("purchase");
  const { data: warehouseOptions = [] } = useWarehouseOptions();
  const { data: supplierOptions = [] } = useSupplierOptions();
  const create = useCreatePurchaseReceipt();
  const update = useUpdatePurchaseReceipt();

  const form = useForm<PurchaseReceiptFormValues>({
    resolver: zodResolver(purchaseReceiptFormSchema),
    defaultValues: emptyPurchaseReceipt,
  });
  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "items",
  });

  // Auto-mint internal Unit IDs for a serial row when the supplier gives none —
  // fills the textarea with qty sequential serials (same as Stock Entry / opening
  // stock, so serial receipts aren't a hand-typing chore). Bug 6.
  async function genSerials(i: number) {
    const itemId = form.getValues(`items.${i}.itemId`);
    const qty = Math.round(Number(form.getValues(`items.${i}.qty`)) || 0);
    if (!itemId || qty <= 0) return;
    try {
      const res = await fetch(`/api/items/${itemId}/next-serials?count=${qty}`);
      if (!res.ok) return;
      const { serials } = (await res.json()) as { serials: string[] };
      form.setValue(`items.${i}.serials`, serials.join("\n"), {
        shouldDirty: true,
      });
    } catch {
      /* ignore — user can still type serials manually */
    }
  }

  // Scan-to-receive: scan/type a barcode or item code → look it up and either
  // bump the matching line's accepted qty or add a new line. Lets the warehouse
  // team receive by scanning each unit (flow-chart step 5).
  const [scanCode, setScanCode] = useState("");
  const [scanBusy, setScanBusy] = useState(false);
  const [scanOpen, setScanOpen] = useState(false);

  async function scanAdd(raw?: string) {
    const c = (raw ?? scanCode).trim();
    if (!c || scanBusy) return;
    setScanBusy(true);
    try {
      const item = await fetchItemByBarcode(c);
      if (!item) {
        toast.error(`No item found for "${c}"`);
        return;
      }
      const items = form.getValues("items");
      const idx = items.findIndex((it) => it.itemId === item.id);
      if (idx >= 0) {
        const next = (Number(form.getValues(`items.${idx}.qty`)) || 0) + 1;
        form.setValue(`items.${idx}.qty`, next, { shouldDirty: true });
        toast.success(`${item.itemName}: accepted qty → ${next}`);
      } else if (items.length === 1 && !items[0].itemId) {
        // fill the initial blank row instead of adding a second
        form.setValue("items.0.itemId", item.id, { shouldDirty: true });
        form.setValue("items.0.qty", 1);
        form.setValue("items.0.rate", item.valuationRate);
        form.setValue("items.0.uom", item.stockUom);
        toast.success(`Added ${item.itemName}`);
      } else {
        append({
          ...emptyPrItem,
          itemId: item.id,
          qty: 1,
          rate: item.valuationRate,
          uom: item.stockUom,
        });
        toast.success(`Added ${item.itemName}`);
      }
      setScanCode("");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Scan lookup failed");
    } finally {
      setScanBusy(false);
    }
  }

  useEffect(() => {
    if (isEdit && existing) {
      form.reset({
        supplierId: existing.supplierId,
        warehouseId: existing.warehouseId,
        quarantineWarehouseId: existing.quarantineWarehouseId,
        purchaseOrderId: existing.purchaseOrderId,
        remarks: existing.remarks ?? "",
        items: existing.items.map((it) => ({
          itemId: it.itemId,
          uom: it.uom ?? "",
          qty: it.qty,
          orderedQty: it.orderedQty ?? null,
          rejectedQty: it.rejectedQty || null,
          quarantineQty: it.quarantineQty || null,
          damagedQty: it.damagedQty || null,
          storageBinId: it.storageBinId ?? null,
          rate: it.rate,
          batchNo: it.batchNo ?? "",
          batchExpiry: it.batchExpiry ? it.batchExpiry.slice(0, 10) : "",
          serials: it.serials ?? "",
        })),
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEdit, existing]);

  useEffect(() => {
    if (!isEdit && prefill) {
      form.reset({
        supplierId: prefill.supplierId,
        warehouseId: prefill.warehouseId,
        quarantineWarehouseId: null,
        purchaseOrderId: prefill.id,
        remarks: "",
        items: prefill.items.map((it) => ({
          itemId: it.itemId,
          uom: "",
          qty: it.remaining,
          orderedQty: it.remaining,
          rejectedQty: null,
          quarantineQty: null,
          damagedQty: null,
          storageBinId: null,
          rate: it.rate,
          batchNo: "",
          batchExpiry: "",
          serials: "",
        })),
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefill, isEdit]);

  const linked = !isEdit && !!prefill;
  const watched = form.watch("items");
  const total = (watched ?? []).reduce(
    (s, r) => s + (Number(r.qty) || 0) * (Number(r.rate) || 0),
    0,
  );
  const pending = create.isPending || update.isPending;

  function onSubmit(values: PurchaseReceiptFormValues) {
    if (isEdit && receiptId) {
      update.mutate(
        { id: receiptId, values },
        { onSuccess: (r) => router.push(`/buying/purchase-receipt/${r.id}`) },
      );
    } else {
      create.mutate(values, {
        onSuccess: (r) => router.push(`/buying/purchase-receipt/${r.id}`),
      });
    }
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
        {linked && (
          <p className="rounded-lg border bg-muted/40 px-4 py-2.5 text-sm">
            Receiving against{" "}
            <span className="font-mono font-medium">{prefill?.name}</span> —
            supplier and warehouse are locked to the order.
          </p>
        )}
        <Card>
          <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <FormField
              control={form.control}
              name="supplierId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Supplier</FormLabel>
                  <Select
                    value={field.value || undefined}
                    onValueChange={field.onChange}
                    disabled={linked}
                  >
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Select…" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {supplierOptions.map((s) => (
                        <SelectItem key={s.id} value={s.id}>
                          {s.supplierName}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="warehouseId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Receive Into</FormLabel>
                  <Select
                    value={field.value || undefined}
                    onValueChange={field.onChange}
                    disabled={linked}
                  >
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Select…" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {warehouseOptions.map((w) => (
                        <SelectItem key={w.id} value={w.id}>
                          {w.warehouseName}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="quarantineWarehouseId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Quarantine Warehouse</FormLabel>
                  <Select
                    value={field.value || undefined}
                    onValueChange={field.onChange}
                  >
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="For QC-held stock…" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {warehouseOptions.map((w) => (
                        <SelectItem key={w.id} value={w.id}>
                          {w.warehouseName}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="remarks"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Remarks</FormLabel>
                  <FormControl>
                    <Input placeholder="Optional…" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </CardContent>
        </Card>

        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-sm font-medium">
              <ScanLine className="size-4 text-muted-foreground" />
              Items
            </h2>
            <div className="flex items-center gap-2">
              <Input
                value={scanCode}
                onChange={(e) => setScanCode(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    scanAdd();
                  }
                }}
                placeholder="Scan / type barcode to receive…"
                className="h-9 w-56 font-mono"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={scanBusy || !scanCode.trim()}
                onClick={() => scanAdd()}
              >
                {scanBusy ? "…" : "Scan in"}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="size-9"
                title="Scan with camera"
                onClick={() => setScanOpen(true)}
              >
                <Camera className="size-4" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => append({ ...emptyPrItem })}
              >
                <Plus className="size-4" />
                Add row
              </Button>
            </div>
          </div>

          {scanOpen && (
            <BarcodeCameraScanner
              title="Scan an item barcode"
              onClose={() => setScanOpen(false)}
              onDetected={(c) => {
                setScanOpen(false);
                scanAdd(c);
              }}
            />
          )}

          <Card>
            <CardContent className="overflow-x-auto p-0">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="p-3 font-medium">Item</th>
                    <th className="w-24 p-3 font-medium">Accepted</th>
                    <th className="w-20 p-3 font-medium">Rejected</th>
                    <th className="w-20 p-3 font-medium">Quarantine</th>
                    <th className="w-20 p-3 font-medium">Damaged</th>
                    <th className="w-28 p-3 font-medium">Rate</th>
                    <th className="w-28 p-3 text-right font-medium">Amount</th>
                    <th className="w-10 p-3" />
                  </tr>
                </thead>
                <tbody>
                  {fields.map((row, i) => {
                    const r = watched?.[i];
                    const amount = (Number(r?.qty) || 0) * (Number(r?.rate) || 0);
                    return (
                      <tr key={row.id} className="border-b last:border-0">
                        <td className="p-2 align-top">
                          <FormField
                            control={form.control}
                            name={`items.${i}.itemId`}
                            render={({ field }) => (
                              <FormItem>
                                <Select
                                  value={field.value || undefined}
                                  onValueChange={(v) => {
                                    field.onChange(v);
                                    const opt = itemOptions.find((o) => o.id === v);
                                    const cur = form.getValues(`items.${i}.rate`);
                                    if (opt && (!cur || cur === 0)) {
                                      form.setValue(
                                        `items.${i}.rate`,
                                        opt.valuationRate,
                                      );
                                    }
                                    if (opt && !form.getValues(`items.${i}.uom`))
                                      form.setValue(
                                        `items.${i}.uom`,
                                        opt.stockUom,
                                      );
                                  }}
                                >
                                  <FormControl>
                                    <SelectTrigger className="w-full">
                                      <SelectValue placeholder="Select item…" />
                                    </SelectTrigger>
                                  </FormControl>
                                  <SelectContent>
                                    {itemOptions.map((o) => (
                                      <SelectItem key={o.id} value={o.id}>
                                        {o.itemCode} — {o.itemName}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                          <FormField
                            control={form.control}
                            name={`items.${i}.uom`}
                            render={({ field }) => (
                              <FormControl>
                                <Input
                                  placeholder="UOM"
                                  className="mt-1.5 h-8 text-xs"
                                  {...field}
                                  value={field.value ?? ""}
                                />
                              </FormControl>
                            )}
                          />
                          {itemOptions.find((o) => o.id === r?.itemId)
                            ?.hasBatchNo && (
                            <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                              <FormField
                                control={form.control}
                                name={`items.${i}.batchNo`}
                                render={({ field }) => (
                                  <FormControl>
                                    <Input
                                      placeholder="Batch / lot"
                                      className="font-mono text-xs"
                                      {...field}
                                      value={field.value ?? ""}
                                    />
                                  </FormControl>
                                )}
                              />
                              <FormField
                                control={form.control}
                                name={`items.${i}.batchExpiry`}
                                render={({ field }) => (
                                  <FormControl>
                                    <Input
                                      type="date"
                                      className="text-xs"
                                      title="Expiry date"
                                      {...field}
                                      value={field.value ?? ""}
                                    />
                                  </FormControl>
                                )}
                              />
                            </div>
                          )}
                          {itemOptions.find((o) => o.id === r?.itemId)
                            ?.hasSerialNo && (
                            <div className="mt-1.5 space-y-1">
                              <div className="flex items-center justify-between">
                                <span className="text-[11px] text-muted-foreground">
                                  Serial numbers — one per line
                                </span>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  className="h-6 px-2 text-xs"
                                  onClick={() => genSerials(i)}
                                >
                                  Auto-generate
                                </Button>
                              </div>
                              <FormField
                                control={form.control}
                                name={`items.${i}.serials`}
                                render={({ field }) => (
                                  <FormControl>
                                    <Textarea
                                      rows={3}
                                      placeholder="Paste supplier serials, or Auto-generate"
                                      className="font-mono text-xs"
                                      {...field}
                                      value={field.value ?? ""}
                                    />
                                  </FormControl>
                                )}
                              />
                            </div>
                          )}
                        </td>
                        <td className="p-2 align-top">
                          <FormField
                            control={form.control}
                            name={`items.${i}.qty`}
                            render={({ field }) => (
                              <FormItem>
                                <FormControl>
                                  <Input
                                    type="number"
                                    step="0.001"
                                    min="0"
                                    value={field.value}
                                    onChange={(e) =>
                                      field.onChange(
                                        e.target.value === ""
                                          ? 0
                                          : Number(e.target.value),
                                      )
                                    }
                                  />
                                </FormControl>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                        </td>
                        {(["rejectedQty", "quarantineQty", "damagedQty"] as const).map(
                          (f) => (
                            <td key={f} className="p-2 align-top">
                              <FormField
                                control={form.control}
                                name={`items.${i}.${f}`}
                                render={({ field }) => (
                                  <FormItem>
                                    <FormControl>
                                      <Input
                                        type="number"
                                        step="0.001"
                                        min="0"
                                        placeholder="0"
                                        value={field.value ?? ""}
                                        onChange={(e) =>
                                          field.onChange(
                                            e.target.value === ""
                                              ? null
                                              : Number(e.target.value),
                                          )
                                        }
                                      />
                                    </FormControl>
                                    <FormMessage />
                                  </FormItem>
                                )}
                              />
                            </td>
                          ),
                        )}
                        <td className="p-2 align-top">
                          <FormField
                            control={form.control}
                            name={`items.${i}.rate`}
                            render={({ field }) => (
                              <FormItem>
                                <FormControl>
                                  <Input
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    value={field.value}
                                    onChange={(e) =>
                                      field.onChange(
                                        e.target.value === ""
                                          ? 0
                                          : Number(e.target.value),
                                      )
                                    }
                                  />
                                </FormControl>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                        </td>
                        <td className="p-3 text-right align-middle tabular-nums text-muted-foreground">
                          {fmtMoney(amount)}
                        </td>
                        <td className="p-2 text-right align-middle">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="size-8"
                            disabled={fields.length === 1}
                            onClick={() => remove(i)}
                          >
                            <Trash2 className="size-4" />
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="border-t">
                    <td colSpan={6} className="p-3 text-right text-sm font-medium">
                      Total (accepted)
                    </td>
                    <td className="p-3 text-right font-semibold tabular-nums">
                      {fmtMoney(total)}
                    </td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </CardContent>
          </Card>
          {form.formState.errors.items?.message && (
            <p className="text-sm text-destructive">
              {form.formState.errors.items.message}
            </p>
          )}
        </div>

        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => router.back()}>
            Cancel
          </Button>
          <Button type="submit" disabled={pending}>
            {pending ? "Saving…" : isEdit ? "Save changes" : "Create draft"}
          </Button>
        </div>
      </form>
    </Form>
  );
}
