"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { api } from "@/lib/axios";
import { useFieldArray, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as SelectPrimitive from "@radix-ui/react-select";
import { ArrowRight, Check, Plus, Trash2 } from "lucide-react";
import {
  Form,
  FormControl,
  FormDescription,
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
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useQueryClient } from "@tanstack/react-query";
import { itemKeys, useItemOptions, useItemStock } from "@/features/items/queries";
import { useWarehouseOptions } from "@/features/warehouses/queries";
import { useSupplierOptions } from "@/features/suppliers/queries";
import { FileAttach } from "@/components/file-attach";
import { cn } from "@/lib/utils";
import {
  PURPOSE_LABELS,
  PURPOSE_DESCRIPTIONS,
  RECEIPT_TYPE_OPTIONS,
  RECEIPT_TYPE_LABELS,
  RECEIPT_TYPE_DESCRIPTIONS,
  TAX_TREATMENTS,
  TAX_TREATMENT_LABELS,
  STOCK_ENTRY_PURPOSES,
  emptyStockEntry,
  emptyStockEntryItem,
  purposeNeeds,
  stockEntryFormSchema,
  type StockEntryFormValues,
} from "./schema";
import {
  useCreateStockEntry,
  useStockEntry,
  useUpdateStockEntry,
} from "./queries";

// The three outward destinations (manager's model). "internal" stays on this
// form; the others belong in another module and redirect.
const ISSUE_DESTS = [
  {
    key: "sale" as const,
    label: "Sale — dealer / distributor / customer",
    desc: "Recorded as a Delivery Note so the customer & sale stay linked.",
  },
  {
    key: "manufacturing" as const,
    label: "Manufacturing consumption",
    desc: "Consumed to build a product — raise a Work Order (ties to the BOM & finished goods).",
  },
  {
    key: "internal" as const,
    label: "Internal use / scrap / write-off",
    desc: "Consumed internally, damaged, or adjusted out — recorded here.",
  },
];

// Live free stock for an item in the source warehouse. null until both are
// known (nothing to cap/show yet — e.g. a pure receipt has no source).
function useAvail(itemId: string, warehouseId: string | null) {
  const { data: rows } = useItemStock(itemId || undefined);
  if (!itemId || !warehouseId) return null;
  return rows?.find((r) => r.warehouseId === warehouseId)?.available ?? 0;
}

// Live availability line under the item picker, shown only when the line issues
// stock OUT of a source warehouse. Green when in stock, rose when empty.
// Called once per row (a child component — never inside the .map()).
function LineAvailability({
  itemId,
  warehouseId,
}: {
  itemId: string;
  warehouseId: string | null;
}) {
  const available = useAvail(itemId, warehouseId);
  if (available === null) return null;
  return (
    <p
      className={
        "mt-1 text-xs font-medium " +
        (available > 0
          ? "text-emerald-600 dark:text-emerald-400"
          : "text-rose-600 dark:text-rose-400")
      }
    >
      {available > 0
        ? `${available.toLocaleString("en-IN")} available — issue up to ${available.toLocaleString("en-IN")}`
        : "0 available — nothing to issue"}
    </p>
  );
}

// Qty input hard-capped at the source warehouse's available stock (for lines
// that issue OUT). Receipt lines pass warehouseId=null → no cap. Called once
// per row so the useItemStock hook isn't called inside the field-array .map().
function QtyCell({
  field,
  itemId,
  warehouseId,
}: {
  field: { value: number; onChange: (v: number) => void };
  itemId: string;
  warehouseId: string | null;
}) {
  const available = useAvail(itemId, warehouseId);
  const capped = available !== null;
  const qtyNum = Number(field.value) || 0;
  const over = capped && qtyNum > (available ?? 0);
  return (
    <>
      <Input
        type="number"
        step="any"
        min="0"
        max={capped ? (available ?? undefined) : undefined}
        aria-invalid={over}
        className={over ? "border-amber-500 focus-visible:ring-amber-500" : undefined}
        value={field.value}
        onChange={(e) => {
          const raw = e.target.value === "" ? 0 : Number(e.target.value);
          field.onChange(capped ? Math.min(Math.max(raw, 0), available ?? 0) : raw);
        }}
      />
      {over && (
        <p className="mt-1 text-[11px] text-amber-600 dark:text-amber-400">
          max {available}
        </p>
      )}
    </>
  );
}

export function StockEntryForm({
  entryId,
  initialItemId,
}: {
  entryId?: string;
  initialItemId?: string;
}) {
  const router = useRouter();
  const fulfilRequestId = useSearchParams().get("requestId");
  const isEdit = !!entryId;
  const { data: existing } = useStockEntry(entryId);
  const { data: itemOptions = [] } = useItemOptions();
  const { data: warehouseOptions = [] } = useWarehouseOptions();
  const { data: supplierOptions = [] } = useSupplierOptions();
  const create = useCreateStockEntry();
  const update = useUpdateStockEntry();

  const form = useForm<StockEntryFormValues>({
    resolver: zodResolver(stockEntryFormSchema),
    // A ?itemId= deep-link (e.g. "Add stock" from an item) pre-selects that
    // item on the first line of a fresh receipt.
    defaultValues:
      !isEdit && initialItemId
        ? {
            ...emptyStockEntry,
            items: [{ ...emptyStockEntryItem, itemId: initialItemId }],
          }
        : emptyStockEntry,
  });
  const { fields, append, remove, replace } = useFieldArray({
    control: form.control,
    name: "items",
  });

  useEffect(() => {
    if (isEdit && existing) {
      form.reset({
        purpose: existing.purpose,
        fromWarehouseId: existing.fromWarehouseId,
        toWarehouseId: existing.toWarehouseId,
        remarks: existing.remarks ?? "",
        receiptType:
          (existing.receiptType as StockEntryFormValues["receiptType"]) ?? "OTHER",
        supplierId: existing.supplierId ?? "",
        taxTreatment: existing.taxTreatment ?? "UNREGISTERED",
        taxRate: existing.taxRate ?? null,
        referenceNo: existing.referenceNo ?? "",
        attachmentUrl: existing.attachmentUrl,
        items: existing.items.map((it) => ({
          itemId: it.itemId,
          qty: it.qty,
          basicRate: it.basicRate,
          isFinishedItem: it.isFinishedItem,
          note: it.note ?? "",
          batchNo: it.batchNo ?? "",
          batchExpiry: it.batchExpiry ? it.batchExpiry.slice(0, 10) : "",
          serials: it.serials ?? "",
        })),
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEdit, existing]);

  // Fulfilling a request: pre-fill purpose / remarks / item lines from the
  // requester's optional draft (editable).
  useEffect(() => {
    if (isEdit || !fulfilRequestId || itemOptions.length === 0) return;
    let cancelled = false;
    api
      .get<{
        draft?: {
          purpose?: string;
          remarks?: string;
          items?: { itemId: string; qty: number }[];
        } | null;
      }>(`/approvals/${fulfilRequestId}`)
      .then(({ data }) => {
        if (cancelled) return;
        const draft = data?.draft ?? null;
        const items = draft?.items ?? [];
        if (!items.length) return;
        if (draft?.purpose)
          form.setValue(
            "purpose",
            draft.purpose as StockEntryFormValues["purpose"],
          );
        if (draft?.remarks) form.setValue("remarks", draft.remarks);
        replace(
          items.map((it) => ({
            ...emptyStockEntryItem,
            itemId: it.itemId,
            qty: it.qty > 0 ? it.qty : 1,
            basicRate:
              itemOptions.find((o) => o.id === it.itemId)?.valuationRate ?? 0,
          })),
        );
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fulfilRequestId, isEdit, itemOptions.length]);

  const purpose = form.watch("purpose");
  const receiptType = form.watch("receiptType");
  const taxTreatment = form.watch("taxTreatment");
  const fromWarehouseId = form.watch("fromWarehouseId");
  const needs = purposeNeeds(purpose);
  // The source warehouse a line draws stock OUT of, or null if this line is a
  // pure receipt (no cap / no availability shown). Only purposes with a source
  // (needs.from) issue stock; on MANUFACTURE/REPACK a finished-item row is an
  // output received IN, not consumed, so it has no source either.
  const lineSourceWarehouseId = (i: number): string | null => {
    if (!needs.from || !fromWarehouseId) return null;
    if (needs.finished && watchedItems?.[i]?.isFinishedItem) return null;
    return fromWarehouseId;
  };
  // Virtual sources/destinations that belong in another module: picking one
  // doesn't post a stock entry — it redirects (Purchase Receipt for a PO buy;
  // Delivery Note for a sale; Work Order for manufacturing) and hides this form.
  const [poReceipt, setPoReceipt] = useState(false);
  const [issueDest, setIssueDest] = useState<"internal" | "sale" | "manufacturing">(
    "internal",
  );
  const hideForm =
    (purpose === "MATERIAL_RECEIPT" && poReceipt) ||
    (purpose === "MATERIAL_ISSUE" && issueDest !== "internal");
  const watchedItems = form.watch("items");
  const isBatchRow = (i: number) =>
    purpose === "MATERIAL_RECEIPT" &&
    !!itemOptions.find((o) => o.id === watchedItems?.[i]?.itemId)?.hasBatchNo;
  const isSerialRow = (i: number) =>
    purpose === "MATERIAL_RECEIPT" &&
    !!itemOptions.find((o) => o.id === watchedItems?.[i]?.itemId)?.hasSerialNo;
  // The tracking mode of the item picked on a line — shown as a chip so it's
  // clear why (or why not) batch/serial fields appear.
  const modeOf = (i: number): "NONE" | "BATCH" | "SERIAL" | null => {
    const o = itemOptions.find((o) => o.id === watchedItems?.[i]?.itemId);
    if (!o) return null;
    return o.hasSerialNo ? "SERIAL" : o.hasBatchNo ? "BATCH" : "NONE";
  };
  const MODE_CHIP: Record<string, { label: string; cls: string }> = {
    NONE: {
      label: "None · each unit auto-barcoded",
      cls: "bg-slate-100 text-slate-600 dark:bg-slate-500/15 dark:text-slate-300",
    },
    BATCH: {
      label: "Batch · one barcode per lot",
      cls: "bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300",
    },
    SERIAL: {
      label: "Serial · unique barcode per unit",
      cls: "bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300",
    },
  };
  const pending = create.isPending || update.isPending;

  // Auto-mint internal Unit IDs for a serialized row when the supplier gives no
  // serials — fills the textarea with qty sequential IDs for review before save.
  // Set the picked item's tracking mode straight from the line — allowed only
  // while it has no stock (the API enforces it). Refresh options so the batch /
  // serial fields (driven off hasBatchNo / hasSerialNo) appear immediately.
  const qc = useQueryClient();
  const [savingMode, setSavingMode] = useState<number | null>(null);
  async function setLineTracking(i: number, mode: "NONE" | "BATCH" | "SERIAL") {
    const itemId = form.getValues(`items.${i}.itemId`);
    if (!itemId) return;
    setSavingMode(i);
    try {
      const res = await fetch(`/api/items/${itemId}/tracking`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode }),
      });
      if (res.ok) await qc.invalidateQueries({ queryKey: itemKeys.all });
    } finally {
      setSavingMode(null);
    }
  }

  async function genSerials(i: number) {
    const itemId = form.getValues(`items.${i}.itemId`);
    const qty = Math.round(Number(form.getValues(`items.${i}.qty`)) || 0);
    if (!itemId || qty <= 0) return;
    try {
      const res = await fetch(`/api/items/${itemId}/next-serials?count=${qty}`);
      if (!res.ok) return;
      const { serials } = (await res.json()) as { serials: string[] };
      form.setValue(`items.${i}.serials`, serials.join("\n"), { shouldDirty: true });
    } catch {
      /* ignore — user can still type serials manually */
    }
  }

  function onSubmit(values: StockEntryFormValues) {
    if (isEdit && entryId) {
      update.mutate(
        { id: entryId, values },
        { onSuccess: (r) => router.push(`/stock/stock-entry/${r.id}`) },
      );
    } else {
      create.mutate(values, {
        onSuccess: async (r) => {
          if (fulfilRequestId) {
            await api
              .post(`/approvals/${fulfilRequestId}/act`, {
                action: "fulfil",
                resultDocType: "StockEntry",
                resultDocId: r.id,
              })
              .catch(() => {});
          }
          router.push(`/stock/stock-entry/${r.id}`);
        },
      });
    }
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
        {fulfilRequestId && !isEdit && (
          <div className="rounded-lg border border-violet-300 bg-violet-50 p-3 text-sm text-violet-900 dark:border-violet-500/30 dark:bg-violet-500/10 dark:text-violet-200">
            Fulfilling a request — creating this stock entry marks it done and
            links it back automatically.
          </div>
        )}
        <Card>
          <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <FormField
              control={form.control}
              name="purpose"
              render={({ field }) => (
                <FormItem className="sm:col-span-2">
                  <FormLabel>Purpose</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger className="w-full">
                        {/* textValue on each item keeps this showing only the label */}
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {STOCK_ENTRY_PURPOSES.map((p) => (
                        // Radix primitive so the description sits OUTSIDE
                        // ItemText — the trigger then shows only the label.
                        <SelectPrimitive.Item
                          key={p}
                          value={p}
                          className="relative flex cursor-default flex-col items-start gap-0.5 rounded-md py-1.5 pr-8 pl-2 text-sm outline-hidden select-none focus:bg-accent focus:text-accent-foreground data-disabled:pointer-events-none data-disabled:opacity-50"
                        >
                          <span className="pointer-events-none absolute top-2 right-2 flex size-4 items-center justify-center">
                            <SelectPrimitive.ItemIndicator>
                              <Check className="size-4" />
                            </SelectPrimitive.ItemIndicator>
                          </span>
                          <SelectPrimitive.ItemText>
                            {PURPOSE_LABELS[p]}
                          </SelectPrimitive.ItemText>
                          <span className="text-xs text-muted-foreground">
                            {PURPOSE_DESCRIPTIONS[p]}
                          </span>
                        </SelectPrimitive.Item>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">
                    {PURPOSE_DESCRIPTIONS[field.value]}
                  </p>
                  <FormMessage />
                </FormItem>
              )}
            />

            {needs.from && (
              <FormField
                control={form.control}
                name="fromWarehouseId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Source Warehouse</FormLabel>
                    <Select
                      value={field.value ?? undefined}
                      onValueChange={field.onChange}
                    >
                      <FormControl>
                        <SelectTrigger className="w-full">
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
            )}

            {needs.to && (
              <FormField
                control={form.control}
                name="toWarehouseId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>
                      {needs.finished ? "Finished Warehouse" : "Target Warehouse"}
                    </FormLabel>
                    <Select
                      value={field.value ?? undefined}
                      onValueChange={field.onChange}
                    >
                      <FormControl>
                        <SelectTrigger className="w-full">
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
            )}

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

            {purpose === "MATERIAL_RECEIPT" && (
              <FormField
                control={form.control}
                name="receiptType"
                render={({ field }) => (
                  <FormItem className="sm:col-span-2 lg:col-span-4">
                    <FormLabel>Where is this stock coming from?</FormLabel>
                    <div className="grid gap-3 sm:grid-cols-3">
                      {/* Virtual source: registered supplier WITH a PO — received
                          in Buying, not here, so this tile redirects. */}
                      <label
                        className={cn(
                          "flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors",
                          poReceipt ? "border-primary bg-primary/5" : "hover:bg-muted/40",
                        )}
                      >
                        <input
                          type="radio"
                          className="mt-1"
                          checked={poReceipt}
                          onChange={() => {
                            setPoReceipt(true);
                            field.onChange(null);
                          }}
                        />
                        <span className="space-y-0.5">
                          <span className="block text-sm font-medium">Registered supplier (has a PO)</span>
                          <span className="block text-xs text-muted-foreground">
                            Received against a purchase order — recorded in Buying.
                          </span>
                        </span>
                      </label>
                      {RECEIPT_TYPE_OPTIONS.map((t) => (
                        <label
                          key={t}
                          className={cn(
                            "flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors",
                            !poReceipt && field.value === t
                              ? "border-primary bg-primary/5"
                              : "hover:bg-muted/40",
                          )}
                        >
                          <input
                            type="radio"
                            className="mt-1"
                            checked={!poReceipt && field.value === t}
                            onChange={() => {
                              setPoReceipt(false);
                              field.onChange(t);
                            }}
                          />
                          <span className="space-y-0.5">
                            <span className="block text-sm font-medium">{RECEIPT_TYPE_LABELS[t]}</span>
                            <span className="block text-xs text-muted-foreground">
                              {RECEIPT_TYPE_DESCRIPTIONS[t]}
                            </span>
                          </span>
                        </label>
                      ))}
                    </div>
                    {poReceipt && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
                        <div className="min-w-0">
                          <p className="font-medium">This is a purchase-order receipt</p>
                          <p className="text-amber-700/90 dark:text-amber-200/80">
                            Goods against a PO are received in Buying so they match the
                            order and run quality inspection — not created here.
                          </p>
                        </div>
                        <Button
                          asChild
                          size="sm"
                          className="shrink-0"
                        >
                          <Link href="/buying/purchase-receipt/new">
                            Go to Purchase Receipt
                            <ArrowRight className="size-3.5" />
                          </Link>
                        </Button>
                      </div>
                    )}
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}

            {purpose === "MATERIAL_RECEIPT" && !poReceipt && receiptType === "DIRECT_PURCHASE" && (
              <>
                <FormField
                  control={form.control}
                  name="supplierId"
                  render={({ field }) => (
                    <FormItem className="sm:col-span-2">
                      <FormLabel>Supplier</FormLabel>
                      <Select
                        value={field.value ?? ""}
                        onValueChange={field.onChange}
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Select the supplier…" />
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
                      <FormDescription>
                        Pick the registered supplier so the purchase stays linked to them.
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="taxTreatment"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Tax treatment</FormLabel>
                      <Select value={field.value ?? ""} onValueChange={field.onChange}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Select…" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {TAX_TREATMENTS.map((t) => (
                            <SelectItem key={t} value={t}>
                              {TAX_TREATMENT_LABELS[t]}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormDescription>
                        How this purchase is taxed — don&apos;t assume tax-free.
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                {taxTreatment === "TAXABLE" && (
                  <FormField
                    control={form.control}
                    name="taxRate"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>GST rate (%)</FormLabel>
                        <FormControl>
                          <Input
                            type="number"
                            min={0}
                            max={100}
                            placeholder="e.g. 18"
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
                )}
              </>
            )}

            {purpose === "MATERIAL_ISSUE" && (
              <div className="sm:col-span-2 lg:col-span-4 space-y-2">
                <p className="text-sm font-medium">Where is this stock going?</p>
                <div className="grid gap-3 sm:grid-cols-3">
                  {ISSUE_DESTS.map((d) => (
                    <label
                      key={d.key}
                      className={cn(
                        "flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors",
                        issueDest === d.key ? "border-primary bg-primary/5" : "hover:bg-muted/40",
                      )}
                    >
                      <input
                        type="radio"
                        className="mt-1"
                        checked={issueDest === d.key}
                        onChange={() => setIssueDest(d.key)}
                      />
                      <span className="space-y-0.5">
                        <span className="block text-sm font-medium">{d.label}</span>
                        <span className="block text-xs text-muted-foreground">{d.desc}</span>
                      </span>
                    </label>
                  ))}
                </div>
                {issueDest !== "internal" && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
                    <div className="min-w-0">
                      <p className="font-medium">
                        {issueDest === "sale"
                          ? "This is a sale"
                          : "This is manufacturing consumption"}
                      </p>
                      <p className="text-amber-700/90 dark:text-amber-200/80">
                        {issueDest === "sale"
                          ? "Sales to dealers or customers go out as a Delivery Note so stock leaves as a sale, not an internal issue."
                          : "Materials consumed to build a product are issued against a Work Order so they tie to the BOM & finished-goods receipt."}
                      </p>
                    </div>
                    <Button asChild size="sm" className="shrink-0">
                      <Link
                        href={
                          issueDest === "sale"
                            ? "/selling/delivery-note/new"
                            : "/manufacturing/work-order/new"
                        }
                      >
                        {issueDest === "sale" ? "Go to Delivery Note" : "Go to Work Orders"}
                        <ArrowRight className="size-3.5" />
                      </Link>
                    </Button>
                  </div>
                )}
              </div>
            )}

            {!hideForm && (
              <>
                <FormField
                  control={form.control}
                  name="referenceNo"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Reference / bill no.</FormLabel>
                      <FormControl>
                        <Input placeholder="Invoice, challan, WO no.…" {...field} value={field.value ?? ""} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="attachmentUrl"
                  render={({ field }) => (
                    <FormItem className="sm:col-span-2">
                      <FormLabel>Attachment</FormLabel>
                      <FileAttach value={field.value} onChange={field.onChange} />
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </>
            )}
          </CardContent>
        </Card>

        {!hideForm && (
          <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-medium">Items</h2>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => append({ ...emptyStockEntryItem })}
            >
              <Plus className="size-4" />
              Add row
            </Button>
          </div>

          <Card>
            <CardContent className="overflow-x-auto p-0">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="p-3 font-medium">Item</th>
                    <th className="w-28 p-3 font-medium">Qty</th>
                    <th className="w-32 p-3 font-medium">Rate</th>
                    {needs.finished && (
                      <th className="w-20 p-3 text-center font-medium">
                        Finished
                      </th>
                    )}
                    <th className="p-3 font-medium">Note</th>
                    <th className="w-10 p-3" />
                  </tr>
                </thead>
                <tbody>
                  {fields.map((row, i) => (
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
                                  const cur = form.getValues(
                                    `items.${i}.basicRate`,
                                  );
                                  if (opt && (!cur || cur === 0)) {
                                    form.setValue(
                                      `items.${i}.basicRate`,
                                      opt.valuationRate,
                                    );
                                  }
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
                        {modeOf(i) &&
                          (() => {
                            const opt = itemOptions.find(
                              (o) => o.id === watchedItems?.[i]?.itemId,
                            );
                            const canEdit =
                              !!opt &&
                              !opt.hasStock &&
                              purpose === "MATERIAL_RECEIPT";
                            if (canEdit)
                              return (
                                <div className="mt-1 flex flex-wrap items-center gap-1">
                                  <span className="text-[10px] text-muted-foreground">
                                    Tracking:
                                  </span>
                                  {(["NONE", "BATCH", "SERIAL"] as const).map((m) => (
                                    <button
                                      key={m}
                                      type="button"
                                      disabled={savingMode === i}
                                      onClick={() => setLineTracking(i, m)}
                                      className={
                                        "rounded border px-1.5 py-0.5 text-[10px] font-medium disabled:opacity-50 " +
                                        (modeOf(i) === m
                                          ? "border-primary bg-primary/10 text-primary"
                                          : "border-border text-muted-foreground hover:bg-muted")
                                      }
                                    >
                                      {m[0] + m.slice(1).toLowerCase()}
                                    </button>
                                  ))}
                                </div>
                              );
                            return (
                              <span
                                className={
                                  "mt-1 inline-block rounded px-1.5 py-0.5 text-[10px] font-medium " +
                                  MODE_CHIP[modeOf(i)!].cls
                                }
                                title={
                                  opt?.hasStock
                                    ? "Locked — this item already has stock"
                                    : undefined
                                }
                              >
                                {MODE_CHIP[modeOf(i)!].label}
                                {opt?.hasStock ? " · locked" : ""}
                              </span>
                            );
                          })()}
                        <LineAvailability
                          itemId={watchedItems?.[i]?.itemId ?? ""}
                          warehouseId={lineSourceWarehouseId(i)}
                        />
                      </td>
                      <td className="p-2 align-top">
                        <FormField
                          control={form.control}
                          name={`items.${i}.qty`}
                          render={({ field }) => (
                            <FormItem>
                              <FormControl>
                                <QtyCell
                                  field={field}
                                  itemId={watchedItems?.[i]?.itemId ?? ""}
                                  warehouseId={lineSourceWarehouseId(i)}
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
                          name={`items.${i}.basicRate`}
                          render={({ field }) => (
                            <FormItem>
                              <FormControl>
                                <Input
                                  type="number"
                                  step="any"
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
                      {needs.finished && (
                        <td className="p-2 text-center align-middle">
                          <FormField
                            control={form.control}
                            name={`items.${i}.isFinishedItem`}
                            render={({ field }) => (
                              <Checkbox
                                checked={field.value}
                                onCheckedChange={field.onChange}
                              />
                            )}
                          />
                        </td>
                      )}
                      <td className="p-2 align-top">
                        <FormField
                          control={form.control}
                          name={`items.${i}.note`}
                          render={({ field }) => (
                            <FormControl>
                              <Input placeholder="—" {...field} />
                            </FormControl>
                          )}
                        />
                        {isBatchRow(i) && (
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
                        {isSerialRow(i) && (
                          <div className="mt-1.5 space-y-1">
                            <div className="flex items-center justify-between">
                              <span className="text-xs text-muted-foreground">
                                Serial numbers — one per line
                              </span>
                              <button
                                type="button"
                                onClick={() => genSerials(i)}
                                className="text-xs font-medium text-primary hover:underline"
                              >
                                Auto-generate IDs
                              </button>
                            </div>
                            <FormField
                              control={form.control}
                              name={`items.${i}.serials`}
                              render={({ field }) => (
                                <FormControl>
                                  <Textarea
                                    rows={3}
                                    placeholder="Paste supplier serials, or Auto-generate IDs"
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
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
          {form.formState.errors.items?.message && (
            <p className="text-sm text-destructive">
              {form.formState.errors.items.message}
            </p>
          )}
          </div>
        )}

        {!hideForm && (
        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => router.back()}
          >
            Cancel
          </Button>
          <Button type="submit" disabled={pending}>
            {pending
              ? "Saving…"
              : isEdit
                ? "Save changes"
                : "Create draft"}
          </Button>
        </div>
        )}
      </form>
    </Form>
  );
}
