"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { api } from "@/lib/axios";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { CustomerPicker, type CustomerHit } from "@/modules/portal/customer-picker";

// Full-page "Deliver to customer" form for the dealer portal. Records the buyer
// (searched globally or newly added) + warranty, hands over, then returns to the
// vehicle page. Accessories carry over from what was fitted before shipping.
export function PortalDeliverForm({
  vehicleId,
  backHref,
}: {
  vehicleId: string;
  backHref: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [customer, setCustomer] = useState<CustomerHit | null>(null);

  const ready = !!customer;

  async function submit() {
    if (!customer) return;
    setBusy(true);
    try {
      await api.post(`/portal/vehicles/${vehicleId}/deliver`, {
        customerId: customer.id,
        customerName: customer.customerName,
      });
      toast.success("Delivered to customer");
      router.push(backHref);
      router.refresh();
    } catch (e) {
      toast.error(
        (e as { response?: { data?: { message?: string } } })?.response?.data?.message ??
          "Could not complete the delivery",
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
          <p className="mt-3 text-xs text-muted-foreground">
            Warranty &amp; coverage are set by Seeka and applied automatically on hand-over —
            you only record the buyer here.
          </p>
        </CardContent>
      </Card>

      <div className="sticky bottom-0 -mx-1 flex items-center justify-between gap-2 border-t bg-background/95 px-1 py-3 backdrop-blur">
        <Button variant="ghost" onClick={() => router.push(backHref)}>Back</Button>
        <Button disabled={busy || !ready} onClick={() => setConfirmOpen(true)}>
          {busy ? "Delivering…" : "Deliver to customer"}
        </Button>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={<>Deliver to {customer?.customerName ?? "the customer"}?</>}
        description={
          <>
            This records the sale and hands the vehicle over to{" "}
            <strong>{customer?.customerName ?? "the customer"}</strong>, issues the warranty
            certificate, and marks it <strong>delivered</strong>. Any accessories fitted
            before shipping are billed on the sale. This can&apos;t be undone.
          </>
        }
        confirmLabel="Deliver & hand over"
        onConfirm={submit}
      />
    </div>
  );
}
