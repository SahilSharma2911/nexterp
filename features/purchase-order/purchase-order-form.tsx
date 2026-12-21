"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useFieldArray, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, Trash2, ScanLine, Camera } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/axios";
import { BarcodeCameraScanner } from "@/components/barcode-scanner";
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
import { Combobox } from "@/components/ui/combobox";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useItemOptions } from "@/features/items/queries";
import { useWarehouseOptions } from "@/features/warehouses/queries";
import { useSupplierOptions } from "@/features/suppliers/queries";
import { fmtMoney } from "@/lib/format";
import {
  PO_REQUIREMENT_SOURCES,
  emptyPoItem,
  emptyPurchaseOrder,
  purchaseOrderFormSchema,
  type PurchaseOrderFormValues,
} from "./schema";
import {
  usePurchaseOrder,
  useCreatePurchaseOrder,
  useUpdatePurchaseOrder,
  useRevisePurchaseOrder,
} from "./queries";

export function PurchaseOrderForm({
  orderId,
  mode = "edit",
}: {
  orderId?: string;
  mode?: "edit" | "revise";
}) {
  const router = useRouter();
  const isEdit = !!orderId;
  const isRevise = mode === "revise";
  const { data: existing } = usePurchaseOrder(orderId);
  // Purchase docs only offer purchasable items.
  const { data: itemOptions = [] } = useItemOptions("purchase");
  const { data: warehouseOptions = [] } = useWarehouseOptions();
  const { data: supplierOptions = [] } = useSupplierOptions();
  const create = useCreatePurchaseOrder();
  const update = useUpdatePurchaseOrder();
  const revise = useRevisePurchaseOrder();
  const [note, setNote] = useState("");

  const form = useForm<PurchaseOrderFormValues>({
    resolver: zodResolver(purchaseOrderFormSchema),
    defaultValues: emptyPurchaseOrder,
  });
  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "items",
  });
  // Opened to fulfil an action request → link back + pre-fill from its draft.
  const fulfilRequestId = useSearchParams().get("requestId");

  // Scan-based PO entry: scan an item / unit / batch barcode to drop it on the
  // order — a new row, or +1 qty if it's already there (MoM #10).
  const [scanCode, setScanCode] = useState("");
  const [scanOpen, setScanOpen] = useState(false);
  async function scanAdd(raw?: string) {
    const code = (raw ?? scanCode).trim();
    if (!code) return;
    try {
      const r = await fetch(`/api/scan?code=${encodeURIComponent(code)}`, {
        cache: "no-store",
      });
      const hit = (await r.json()) as { itemId?: string; label?: string } | null;
      if (!hit?.itemId) {
        toast.error(`No item found for "${code}"`);
        return;
      }
      const rows = form.getValues("items") ?? [];
      const idx = rows.findIndex((x) => x.itemId === hit.itemId);
      if (idx >= 0) {
        form.setValue(`items.${idx}.qty`, Number(rows[idx].qty || 0) + 1, {
          shouldDirty: true,
        });
      } else {
        const opt = itemOptions.find((o) => o.id === hit.itemId);
        append({ itemId: hit.itemId, qty: 1, rate: opt?.valuationRate ?? 0 });
      }
      toast.success(`Added ${hit.label ?? "item"}`);
      setScanCode("");
    } catch {
      toast.error("Scan lookup failed");
    }
  }

  useEffect(() => {
    if (isEdit && existing) {
      form.reset({
        supplierId: existing.supplierId,
        warehouseId: existing.warehouseId,
        requiredBy: existing.requiredBy ? existing.requiredBy.slice(0, 10) : null,
        requirementSource: existing.requirementSource ?? "Manual",
        taxPercent: existing.taxPercent ?? null,
        remarks: existing.remarks ?? "",
        items: existing.items.map((it) => ({
          itemId: it.itemId,
          qty: it.qty,
          rate: it.rate,
        })),
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEdit, existing]);

  // Fulfilling a request: pre-fill item lines + remarks from the requester's
  // optional draft. Rates default from each item's valuation (editable).
  useEffect(() => {
    if (isEdit || !fulfilRequestId || itemOptions.length === 0) return;
    let cancelled = false;
    api
      .get<{ draft?: { remarks?: string; items?: { itemId: string; qty: number }[] } | null }>(
        `/approvals/${fulfilRequestId}`,
      )
      .then(({ data }) => {
        if (cancelled) return;
        const draft = data?.draft ?? null;
        const items = draft?.items ?? [];
        if (!items.length) return;
        if (draft?.remarks) form.setValue("remarks", draft.remarks);
        form.setValue(
          "items",
          items.map((it) => ({
            itemId: it.itemId,
            qty: it.qty > 0 ? it.qty : 1,
            rate: itemOptions.find((o) => o.id === it.itemId)?.valuationRate ?? 0,
          })),
        );
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fulfilRequestId, isEdit, itemOptions.length]);

  const watched = form.watch("items");
  const taxPercent = form.watch("taxPercent");
  const net = (watched ?? []).reduce(
    (s, r) => s + (Number(r.qty) || 0) * (Number(r.rate) || 0),
    0,
  );
  const taxAmount = (net * (Number(taxPercent) || 0)) / 100;
  const grand = net + taxAmount;
  const pending = create.isPending || update.isPending || revise.isPending;

  function onSubmit(values: PurchaseOrderFormValues) {
    const go = (r: { id: string }) =>
      router.push(`/buying/purchase-order/${r.id}`);
    if (isRevise && orderId) {
      revise.mutate(
        { id: orderId, values, note },
        { onSuccess: () => router.push(`/buying/purchase-order/${orderId}`) },
      );
    } else if (isEdit && orderId) {
      update.mutate({ id: orderId, values }, { onSuccess: go });
    } else {
      create.mutate(values, {
        onSuccess: async (r) => {
          if (fulfilRequestId) {
            await api
              .post(`/approvals/${fulfilRequestId}/act`, {
                action: "fulfil",
                resultDocType: "PurchaseOrder",
                resultDocId: r.id,
              })
              .catch(() => {});
          }
          go(r);
        },
      });
    }
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
        {fulfilRequestId && !isEdit && (
          <div className="rounded-lg border border-violet-300 bg-violet-50 p-3 text-sm text-violet-900 dark:border-violet-500/30 dark:bg-violet-500/10 dark:text-violet-200">
            Fulfilling a request — creating this purchase order marks it done and
            links it back automatically.
          </div>
        )}
        <Card>
          <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <FormField
              control={form.control}
              name="supplierId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Supplier</FormLabel>
                  <Select
                    value={field.value || undefined}
                    onValueChange={field.onChange}
                    disabled={isRevise}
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
                  <FormLabel>Target Warehouse</FormLabel>
                  <Select
                    value={field.value || undefined}
                    onValueChange={field.onChange}
                    disabled={isRevise}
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
              name="requiredBy"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Required By</FormLabel>
                  <FormControl>
                    <Input
                      type="date"
                      value={field.value ?? ""}
                      onChange={(e) => field.onChange(e.target.value || null)}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="requirementSource"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Requirement source</FormLabel>
                  <Select
                    value={field.value || undefined}
                    onValueChange={field.onChange}
                  >
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Manual" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {PO_REQUIREMENT_SOURCES.map((s) => (
                        <SelectItem key={s} value={s}>
                          {s}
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
              name="taxPercent"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Tax %</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      min="0"
                      max="100"
                      step="0.01"
                      placeholder="0"
                      value={field.value ?? ""}
                      onChange={(e) =>
                        field.onChange(
                          e.target.value === "" ? null : Number(e.target.value),
                        )
                      }
                    />
                  </FormControl>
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
            <h2 className="text-sm font-medium">Items</h2>
            <div className="flex items-center gap-2">
              {/* Scan-based entry: scanner gun types + Enter, or camera. */}
              <div className="relative">
                <ScanLine className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
                <Input
                  value={scanCode}
                  onChange={(e) => setScanCode(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      scanAdd();
                    }
                  }}
                  placeholder="Scan item barcode…"
                  className="h-9 w-48 pl-8 font-mono"
                />
              </div>
              <Button
                type="button"
                variant="outline"
                size="icon"
                title="Scan with camera"
                onClick={() => setScanOpen(true)}
              >
                <Camera className="size-4" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => append({ ...emptyPoItem })}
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
                    <th className="w-28 p-3 font-medium">Qty</th>
                    <th className="w-32 p-3 font-medium">Rate</th>
                    <th className="w-32 p-3 text-right font-medium">Amount</th>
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
                                <Combobox
                                  options={itemOptions.map((o) => ({
                                    value: o.id,
                                    label: `${o.itemCode} — ${o.itemName}`,
                                  }))}
                                  value={field.value}
                                  onChange={(v) => {
                                    field.onChange(v);
                                    const opt = itemOptions.find((o) => o.id === v);
                                    const cur = form.getValues(`items.${i}.rate`);
                                    if (opt && (!cur || cur === 0)) {
                                      form.setValue(
                                        `items.${i}.rate`,
                                        opt.valuationRate,
                                      );
                                    }
                                  }}
                                  placeholder="Select item…"
                                  searchPlaceholder="Search items…"
                                />
                                <FormMessage />
                              </FormItem>
                            )}
                          />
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
                    <td colSpan={3} className="p-2 text-right text-sm text-muted-foreground">
                      Net
                    </td>
                    <td className="p-2 text-right tabular-nums">
                      {fmtMoney(net)}
                    </td>
                    <td />
                  </tr>
                  <tr>
                    <td colSpan={3} className="p-2 text-right text-sm text-muted-foreground">
                      Tax ({Number(taxPercent) || 0}%)
                    </td>
                    <td className="p-2 text-right tabular-nums">
                      {fmtMoney(taxAmount)}
                    </td>
                    <td />
                  </tr>
                  <tr className="border-t">
                    <td colSpan={3} className="p-3 text-right text-sm font-medium">
                      Grand Total
                    </td>
                    <td className="p-3 text-right font-semibold tabular-nums">
                      {fmtMoney(grand)}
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

        {isRevise && (
          <Card>
            <CardContent>
              <FormLabel>Revision note</FormLabel>
              <Input
                className="mt-1"
                placeholder="What changed and why…"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
              <p className="mt-2 text-xs text-muted-foreground">
                Revising snapshots the current version and re-reserves ordered
                stock. Allowed only before any goods are received.
              </p>
            </CardContent>
          </Card>
        )}

        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => router.back()}>
            Cancel
          </Button>
          <Button type="submit" disabled={pending}>
            {pending
              ? "Saving…"
              : isRevise
                ? "Save revision"
                : isEdit
                  ? "Save changes"
                  : "Create draft"}
          </Button>
        </div>
      </form>
    </Form>
  );
}
