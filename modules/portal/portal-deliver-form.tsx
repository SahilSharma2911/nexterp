"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Search, UserPlus, X, Check } from "lucide-react";
import { api } from "@/lib/axios";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/confirm-dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export type DeliverOptions = {
  warrantyPlans: { id: string; name: string; code: string }[];
};

type CustomerHit = {
  id: string;
  customerName: string;
  phone: string | null;
  city: string | null;
  dealerName: string | null;
};

// Pick an existing customer by global search, or add a new one.
function CustomerPicker({
  value,
  onPick,
}: {
  value: { id: string; name: string } | null;
  onPick: (c: { id: string; name: string } | null) => void;
}) {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<CustomerHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [adding, setAdding] = useState(false);
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState({
    customerName: "",
    phone: "",
    email: "",
    pan: "",
    aadhaar: "",
    addressLine1: "",
    addressLine2: "",
    city: "",
    state: "",
    postalCode: "",
  });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const setField = (k: keyof typeof draft) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setDraft((d) => ({ ...d, [k]: e.target.value }));

  useEffect(() => {
    if (value || adding) return;
    if (q.trim().length < 2) {
      setHits([]);
      return;
    }
    setSearching(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      try {
        const { data } = await api.get<CustomerHit[]>("/portal/customers", { params: { q } });
        setHits(data);
      } catch {
        setHits([]);
      } finally {
        setSearching(false);
      }
    }, 300);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [q, value, adding]);

  async function create() {
    const name = draft.customerName.trim();
    if (!name) return;
    setCreating(true);
    try {
      const { data } = await api.post<CustomerHit>("/portal/customers", {
        customerName: name,
        phone: draft.phone || null,
        email: draft.email || null,
        pan: draft.pan || null,
        aadhaar: draft.aadhaar || null,
        addressLine1: draft.addressLine1 || null,
        addressLine2: draft.addressLine2 || null,
        city: draft.city || null,
        state: draft.state || null,
        postalCode: draft.postalCode || null,
      });
      toast.success("Customer added");
      onPick({ id: data.id, name: data.customerName });
      setAdding(false);
      setDraft({
        customerName: "",
        phone: "",
        email: "",
        pan: "",
        aadhaar: "",
        addressLine1: "",
        addressLine2: "",
        city: "",
        state: "",
        postalCode: "",
      });
    } catch (e) {
      toast.error(
        (e as { response?: { data?: { message?: string } } })?.response?.data?.message ??
          "Could not add the customer",
      );
    } finally {
      setCreating(false);
    }
  }

  if (value) {
    return (
      <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/5 p-2.5">
        <span className="flex items-center gap-2 text-sm">
          <Check className="size-4 text-emerald-600 dark:text-emerald-400" />
          <span className="font-medium">{value.name}</span>
        </span>
        <Button size="sm" variant="ghost" onClick={() => onPick(null)}>
          <X className="size-4" /> Change
        </Button>
      </div>
    );
  }

  if (adding) {
    return (
      <div className="space-y-3 rounded-lg border p-3">
        <div className="space-y-1">
          <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">Buyer</p>
          <div className="grid gap-2 sm:grid-cols-2">
            <Input placeholder="Full name *" value={draft.customerName} onChange={setField("customerName")} />
            <Input placeholder="Phone *" value={draft.phone} onChange={setField("phone")} />
            <Input placeholder="Email" value={draft.email} onChange={setField("email")} className="sm:col-span-2" />
          </div>
        </div>

        <div className="space-y-1">
          <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">Identification (KYC)</p>
          <div className="grid gap-2 sm:grid-cols-2">
            <Input placeholder="PAN" value={draft.pan} onChange={setField("pan")} />
            <Input placeholder="Aadhaar no." value={draft.aadhaar} onChange={setField("aadhaar")} />
          </div>
        </div>

        <div className="space-y-1">
          <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">Address</p>
          <div className="grid gap-2 sm:grid-cols-2">
            <Input placeholder="Address line 1" value={draft.addressLine1} onChange={setField("addressLine1")} className="sm:col-span-2" />
            <Input placeholder="Address line 2" value={draft.addressLine2} onChange={setField("addressLine2")} className="sm:col-span-2" />
            <Input placeholder="City" value={draft.city} onChange={setField("city")} />
            <Input placeholder="State" value={draft.state} onChange={setField("state")} />
            <Input placeholder="Pincode" value={draft.postalCode} onChange={setField("postalCode")} />
          </div>
        </div>

        <div className="flex justify-end gap-2">
          <Button size="sm" variant="ghost" onClick={() => setAdding(false)}>Cancel</Button>
          <Button
            size="sm"
            disabled={!draft.customerName.trim() || !draft.phone.trim() || creating}
            onClick={create}
          >
            {creating ? "Adding…" : "Add customer"}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="relative">
        <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
        <Input className="pl-8" placeholder="Search customers by name or phone…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {q.trim().length >= 2 && (
        <div className="overflow-hidden rounded-lg border">
          {searching ? (
            <p className="px-3 py-2 text-xs text-muted-foreground">Searching…</p>
          ) : hits.length === 0 ? (
            <p className="px-3 py-2 text-xs text-muted-foreground">No match.</p>
          ) : (
            <ul className="max-h-56 divide-y overflow-auto">
              {hits.map((h) => (
                <li key={h.id}>
                  <button
                    type="button"
                    className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-muted/40"
                    onClick={() => onPick({ id: h.id, name: h.customerName })}
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{h.customerName}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {[h.phone, h.city, h.dealerName].filter(Boolean).join(" · ") || "—"}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      <Button type="button" variant="outline" size="sm" onClick={() => setAdding(true)}>
        <UserPlus className="size-4" /> Add new customer
      </Button>
    </div>
  );
}

// Full-page "Deliver to customer" form for the dealer portal. Records the buyer
// (searched globally or newly added) + warranty, hands over, then returns to the
// vehicle page. Accessories carry over from what was fitted before shipping.
export function PortalDeliverForm({
  vehicleId,
  options,
  defaultPlanId,
  backHref,
}: {
  vehicleId: string;
  options: DeliverOptions;
  defaultPlanId: string | null;
  backHref: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [customer, setCustomer] = useState<{ id: string; name: string } | null>(null);
  const [planId, setPlanId] = useState(defaultPlanId ?? "");

  const ready = !!customer && !!planId;

  async function submit() {
    if (!customer) return;
    setBusy(true);
    try {
      await api.post(`/portal/vehicles/${vehicleId}/deliver`, {
        customerId: customer.id,
        customerName: customer.name,
        warrantyPlanId: planId,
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
      <div className="grid gap-4 lg:grid-cols-2">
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
            <CardTitle className="text-sm">Warranty</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1.5">
            <Label>Warranty plan</Label>
            <Select value={planId || undefined} onValueChange={setPlanId}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Select a warranty plan…" />
              </SelectTrigger>
              <SelectContent>
                {options.warrantyPlans.map((p) => (
                  <SelectItem key={p.id} value={p.id}>{p.name} · {p.code}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              Required — issues the warranty certificate on hand-over.
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="sticky bottom-0 -mx-1 flex items-center justify-between gap-2 border-t bg-background/95 px-1 py-3 backdrop-blur">
        <Button variant="ghost" onClick={() => router.push(backHref)}>Back</Button>
        <Button disabled={busy || !ready} onClick={() => setConfirmOpen(true)}>
          {busy ? "Delivering…" : "Deliver to customer"}
        </Button>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={<>Deliver to {customer?.name ?? "the customer"}?</>}
        description={
          <>
            This records the sale and hands the vehicle over to{" "}
            <strong>{customer?.name ?? "the customer"}</strong>, issues the warranty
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
