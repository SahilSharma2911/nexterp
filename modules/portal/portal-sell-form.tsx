"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { api } from "@/lib/axios";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { CustomerPicker, type CustomerHit } from "@/modules/portal/customer-picker";
import { fmtMoney, fmtQty } from "@/lib/format";

// Full-page "Sell to customer" form for a spare part / accessory — the parts
// counterpart of the vehicle deliver flow. Records the buyer, qty & price, then
// issues the stock out of the dealer's warehouse.
export function PortalSellForm({
  itemId,
  itemName,
  uom,
  available,
  defaultPrice,
  backHref,
}: {
  itemId: string;
  itemName: string;
  uom: string;
  available: number;
  defaultPrice: number;
  backHref: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [customer, setCustomer] = useState<CustomerHit | null>(null);
  const [qty, setQty] = useState("1");
  const [price, setPrice] = useState(defaultPrice > 0 ? String(defaultPrice) : "");

  const qtyNum = Number(qty);
  const priceNum = Number(price);
  const qtyOk = qtyNum > 0 && qtyNum <= available;
  const qtyOver = qty.trim() !== "" && qtyNum > available;
  const priceOk = priceNum >= 0 && price.trim() !== "";
  const ready = !!customer && qtyOk && priceOk;
  const total = qtyOk && priceOk ? qtyNum * priceNum : 0;

  async function submit() {
    if (!customer) return;
    setBusy(true);
    try {
      await api.post(`/portal/stock/${itemId}/sell`, {
        customerId: customer.id,
        customerName: customer.customerName,
        qty: qtyNum,
        unitPrice: priceNum,
      });
      toast.success("Sold to customer");
      router.push(backHref);
      router.refresh();
    } catch (e) {
      toast.error(
        (e as { response?: { data?: { message?: string } } })?.response?.data?.message ??
          "Could not complete the sale",
      );
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Customer</CardTitle>
        </CardHeader>
        <CardContent>
          <CustomerPicker value={customer} onPick={setCustomer} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Sale</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Quantity ({uom})</Label>
              <Input
                type="number"
                min={1}
                max={available}
                step="any"
                value={qty}
                aria-invalid={qtyOver}
                className={qtyOver ? "border-amber-500 focus-visible:ring-amber-500" : undefined}
                onChange={(e) => {
                  const raw = e.target.value;
                  if (raw === "") {
                    setQty("");
                    return;
                  }
                  // Hard-cap at available stock so you can't oversell.
                  const clamped = Math.min(Math.max(Number(raw), 0), available);
                  setQty(String(clamped));
                }}
              />
              <p
                className={
                  "text-[11px] font-medium " +
                  (available > 0
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-rose-600 dark:text-rose-400")
                }
              >
                {available > 0
                  ? `${fmtQty(available)} in stock — you can sell up to ${fmtQty(available)}`
                  : "0 in stock — nothing to sell"}
              </p>
              {qtyOver && (
                <p className="text-[11px] text-amber-600 dark:text-amber-400">max {available}</p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label>Unit price (₹)</Label>
              <Input
                type="number"
                min={0}
                step="any"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="0.00"
              />
            </div>
          </div>
          <div className="flex items-center justify-between rounded-lg border bg-muted/30 px-3 py-2.5 text-sm">
            <span className="text-muted-foreground">Total</span>
            <span className="text-lg font-bold tabular-nums">{fmtMoney(total)}</span>
          </div>
          {qty.trim() !== "" && !qtyOk && (
            <p className="text-xs text-destructive">
              Enter a quantity between 1 and {fmtQty(available)}.
            </p>
          )}
        </CardContent>
      </Card>

      <div className="sticky bottom-0 -mx-1 flex items-center justify-between gap-2 border-t bg-background/95 px-1 py-3 backdrop-blur">
        <Button variant="ghost" onClick={() => router.push(backHref)}>Back</Button>
        <Button disabled={busy || !ready} onClick={() => setConfirmOpen(true)}>
          {busy ? "Selling…" : "Sell to customer"}
        </Button>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={<>Sell to {customer?.customerName ?? "the customer"}?</>}
        description={
          <>
            This records the sale of <strong>{fmtQty(qtyNum)} {uom}</strong> of{" "}
            <strong>{itemName}</strong> to{" "}
            <strong>{customer?.customerName ?? "the customer"}</strong> for{" "}
            <strong>{fmtMoney(total)}</strong> and issues it from your stock. This
            can&apos;t be undone.
          </>
        }
        confirmLabel="Sell & issue"
        onConfirm={submit}
      />
    </div>
  );
}
