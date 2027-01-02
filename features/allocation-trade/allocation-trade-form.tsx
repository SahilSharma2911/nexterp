"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useFieldArray, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import { api } from "@/lib/axios";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Combobox } from "@/components/ui/combobox";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { TileSelect } from "@/components/tile-select";
import { useFormDraft } from "@/components/form-draft";
import { useItemOptions, useItemStock } from "@/features/items/queries";
import { useDealerOptions } from "@/modules/dms/dealers/queries";
import { dealerNetworkLabel } from "@/modules/dms/dealers/schema";
import {
  StaffCustomerPicker,
  type CustomerHit,
} from "@/modules/dms/customers/staff-customer-picker";
import {
  PURPOSE_META,
  TRADE_PURPOSES,
  allocationTradeSchema,
  type AllocationTradeValues,
  type TradePurpose,
} from "./schema";

// Live available stock for a line's item in its home warehouse. Returns null
// until an item with a warehouse is picked (nothing to cap yet).
function useLineAvailable(itemId: string, warehouseId: string | null) {
  const { data: rows } = useItemStock(itemId || undefined);
  if (!itemId || !warehouseId) return null;
  const row = rows?.find((r) => r.warehouseId === warehouseId);
  return row?.available ?? 0;
}

// One item line: model picker + live stock hint (green when in stock) + a qty
// input hard-capped at available, so you can't allocate/sell more than exists.
function TradeLine({
  form,
  index,
  items,
  homeWhById,
  isReturn,
  canRemove,
  onRemove,
}: {
  form: ReturnType<typeof useForm<AllocationTradeValues>>;
  index: number;
  items: { id: string; itemCode: string; itemName: string }[];
  homeWhById: Map<string, string | null>;
  isReturn: boolean;
  canRemove: boolean;
  onRemove: () => void;
}) {
  const lid = form.watch(`items.${index}.itemId`) ?? "";
  const wh = homeWhById.get(lid) ?? null;
  const available = useLineAvailable(lid, wh);
  // Returns are inbound — no cap. Otherwise cap the qty at what's on hand.
  const capped = !isReturn && available !== null;

  return (
    <div className="flex items-start gap-2">
      <FormField
        control={form.control}
        name={`items.${index}.itemId`}
        render={({ field }) => (
          <FormItem className="flex-1">
            <FormControl>
              <Combobox
                options={items.map((it) => ({ value: it.id, label: `${it.itemCode} — ${it.itemName}` }))}
                value={field.value}
                onChange={field.onChange}
                placeholder="Select an item…"
                searchPlaceholder="Search items…"
              />
            </FormControl>
            {!isReturn && lid && (
              wh === null ? (
                <p className="mt-1 text-xs text-amber-600 dark:text-amber-400">
                  No home warehouse set on this item.
                </p>
              ) : (
                <p
                  className={
                    "mt-1 text-xs font-medium " +
                    ((available ?? 0) > 0
                      ? "text-emerald-600 dark:text-emerald-400"
                      : "text-rose-600 dark:text-rose-400")
                  }
                >
                  {(available ?? 0) > 0
                    ? `${(available ?? 0).toLocaleString("en-IN")} in stock — you can issue up to ${(available ?? 0).toLocaleString("en-IN")}`
                    : "0 in stock — not enough to issue"}
                </p>
              )
            )}
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name={`items.${index}.qty`}
        render={({ field }) => {
          const qtyNum = Number(field.value) || 0;
          const over = capped && qtyNum > (available ?? 0);
          return (
            <FormItem className="w-24">
              <FormControl>
                <Input
                  type="number"
                  step="any"
                  min="0"
                  max={capped ? (available ?? undefined) : undefined}
                  placeholder="Qty"
                  aria-invalid={over}
                  className={over ? "border-amber-500 focus-visible:ring-amber-500" : undefined}
                  value={field.value}
                  onChange={(e) => {
                    const raw = e.target.value === "" ? 0 : Number(e.target.value);
                    // Hard-cap at available stock so you can't oversell/allocate.
                    const val = capped ? Math.min(Math.max(raw, 0), available ?? 0) : raw;
                    field.onChange(val);
                  }}
                />
              </FormControl>
              {over && (
                <p className="text-[11px] text-amber-600 dark:text-amber-400">max {available}</p>
              )}
              <FormMessage />
            </FormItem>
          );
        }}
      />
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-9"
        onClick={onRemove}
        disabled={!canRemove}
      >
        <Trash2 className="size-4" />
      </Button>
    </div>
  );
}

export function AllocationTradeForm({ approverLabel }: { approverLabel: string }) {
  const router = useRouter();
  const { data: items = [] } = useItemOptions("sell");
  const { data: dealers = [] } = useDealerOptions();
  // Rich customer picker (search + full profile) keeps its selection here so the
  // selected card can show all the buyer's info, not just the id on the form.
  const [customer, setCustomer] = useState<CustomerHit | null>(null);
  // Open warranty claims to tie a warranty issue to (so parts are recorded on it).
  const { data: claims = [] } = useQuery({
    queryKey: ["warranty-claim-options"],
    queryFn: async () =>
      (await api.get<{ id: string; label: string }[]>("/warranty-claims/options")).data,
    staleTime: 60_000,
  });
  const [done, setDone] = useState<string | null>(null);

  const form = useForm<AllocationTradeValues>({
    resolver: zodResolver(allocationTradeSchema),
    defaultValues: {
      purpose: "SELL_DEALER",
      dealerWarehouseId: "",
      customerId: "",
      warrantyClaimId: "",
      reference: "",
      remarks: "",
      items: [{ itemId: "", qty: 1, rate: null }],
    },
  });
  const lines = useFieldArray({ control: form.control, name: "items" });
  // Local autosave — don't lose a part-built sale/allocation to a power cut.
  const draft = useFormDraft("allocation-trade-new", form);
  const purpose = form.watch("purpose") as TradePurpose;
  const meta = PURPOSE_META[purpose];
  const isReturn = purpose === "DEALER_RETURN";

  const homeWhById = new Map(items.map((it) => [it.id, it.defaultWarehouseId]));
  const dealerOpts = dealers
    .filter((d) => d.warehouseId)
    .map((d) => ({
      value: d.warehouseId as string,
      label: `${d.name} · ${d.code} (${dealerNetworkLabel(d)})`,
    }));

  const run = useMutation({
    mutationFn: async (v: AllocationTradeValues) => {
      const { data } = await api.post<{ docs: string[]; pending: boolean }>("/allocation-trade", {
        purpose: v.purpose,
        dealerWarehouseId: v.dealerWarehouseId || null,
        customerId: v.customerId || null,
        warrantyClaimId: v.warrantyClaimId || null,
        reference: v.reference || null,
        remarks: v.remarks || null,
        items: v.items
          .filter((i) => i.itemId && i.qty > 0)
          .map((i) => ({ itemId: i.itemId, qty: i.qty })),
      });
      return data;
    },
    onSuccess: ({ docs, pending }) => {
      toast.success(
        pending
          ? `Raised ${docs.join(", ")} — awaiting ${approverLabel} approval`
          : `${meta.label} — posted ${docs.join(", ")}`,
      );
      draft.clear();
      setDone(pending ? `pending:${docs.join(", ")}` : docs.join(", "));
    },
    onError: (e: unknown) => {
      const msg =
        (e as { response?: { data?: { message?: string } } })?.response?.data?.message ??
        "Could not post the trade";
      toast.error(msg);
    },
  });

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit((v) => run.mutate(v))} className="space-y-4">
        {draft.bar}
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">What are you doing?</CardTitle>
          </CardHeader>
          <CardContent>
            <FormField
              control={form.control}
              name="purpose"
              render={({ field }) => (
                <FormItem>
                  <FormControl>
                    <TileSelect
                      value={field.value}
                      onChange={field.onChange}
                      columns={3}
                      options={TRADE_PURPOSES.filter((p) => p !== "DEALER_RETURN").map((p) => ({
                        value: p,
                        label: PURPOSE_META[p].label,
                        description: PURPOSE_META[p].blurb,
                      }))}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">
              {meta.party === "dealer" ? "Dealer / distributor" : "Customer"}
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            {meta.party === "dealer" ? (
              <FormField
                control={form.control}
                name="dealerWarehouseId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Dealer / distributor</FormLabel>
                    <FormControl>
                      <Combobox
                        options={dealerOpts}
                        value={field.value ?? ""}
                        onChange={field.onChange}
                        placeholder="Select a dealer or distributor…"
                        searchPlaceholder="Search dealers / distributors…"
                      />
                    </FormControl>
                    <FormDescription>
                      {dealerOpts.length === 0
                        ? "No dealer or distributor has a warehouse yet — add one first."
                        : isReturn
                          ? "Stock comes back from this party's warehouse."
                          : "Stock moves into this party's warehouse."}
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            ) : (
              <FormField
                control={form.control}
                name="customerId"
                render={({ field }) => (
                  <FormItem className="sm:col-span-2">
                    <FormLabel>Customer</FormLabel>
                    <FormControl>
                      <StaffCustomerPicker
                        value={field.value ?? null}
                        selected={customer}
                        onChange={(c) => {
                          setCustomer(c);
                          field.onChange(c?.id ?? "");
                        }}
                      />
                    </FormControl>
                    <FormDescription>
                      Search by name, phone, email or PAN — or add a new customer.
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}
            {purpose === "WARRANTY_ISSUE" && (
              <FormField
                control={form.control}
                name="warrantyClaimId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Warranty claim</FormLabel>
                    <FormControl>
                      <Combobox
                        options={claims.map((c) => ({ value: c.id, label: c.label }))}
                        value={field.value ?? ""}
                        onChange={field.onChange}
                        placeholder="Link to a warranty claim…"
                        searchPlaceholder="Search claims (name / VIN)…"
                      />
                    </FormControl>
                    <FormDescription>
                      {claims.length === 0
                        ? "No open claims — issued parts won't be recorded on a claim."
                        : "The issued parts get recorded on this claim for warranty tracking."}
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle className="text-sm">Items</CardTitle>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => lines.append({ itemId: "", qty: 1, rate: null })}
            >
              <Plus className="size-4" /> Add item
            </Button>
          </CardHeader>
          <CardContent className="space-y-2">
            {lines.fields.map((row, i) => (
              <TradeLine
                key={row.id}
                form={form}
                index={i}
                items={items}
                homeWhById={homeWhById}
                isReturn={isReturn}
                canRemove={lines.fields.length > 1}
                onRemove={() => lines.remove(i)}
              />
            ))}
            {meta.charged && (
              <p className="text-xs text-muted-foreground">
                Sold at each item&apos;s standard selling price — the invoice is
                raised on fulfilment and can be adjusted there.
              </p>
            )}
            {isReturn ? (
              <p className="text-xs text-muted-foreground">
                A dealer return is inbound stock — it posts directly, no approval.
              </p>
            ) : (
              <p className="text-xs text-amber-600 dark:text-amber-400">
                This is raised for approval — {approverLabel} must approve before
                stock moves.
              </p>
            )}
            <FormField
              control={form.control}
              name="remarks"
              render={({ field }) => (
                <FormItem className="pt-2">
                  <FormLabel>Remarks</FormLabel>
                  <FormControl>
                    <Textarea rows={2} placeholder="Optional…" {...field} value={field.value ?? ""} />
                  </FormControl>
                </FormItem>
              )}
            />
          </CardContent>
        </Card>

        {done && (
          <div className="rounded-lg border border-green-300 bg-green-50 p-3 text-sm text-green-800 dark:bg-green-500/10 dark:text-green-300">
            {done.startsWith("pending:") ? (
              <>
                Raised <span className="font-medium">{done.slice(8)}</span> for
                approval. {approverLabel} approves it on the{" "}
                <span className="font-medium">Requests</span> tab, then it&apos;s
                fulfilled and stock moves.
              </>
            ) : (
              <>
                Posted <span className="font-medium">{done}</span>. Stock has
                moved — see the Allocate &amp; Sell history.
              </>
            )}
          </div>
        )}

        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => router.push("/stock/allocation")}>
            {done ? "Done" : "Cancel"}
          </Button>
          <Button type="submit" disabled={run.isPending}>
            {run.isPending ? "Submitting…" : isReturn ? "Post return" : "Raise for approval"}
          </Button>
        </div>
      </form>
    </Form>
  );
}
