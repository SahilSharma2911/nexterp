"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Search, UserPlus, X, Check, Phone, Mail, MapPin, CreditCard } from "lucide-react";
import { api } from "@/lib/axios";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export type CustomerHit = {
  id: string;
  customerName: string;
  phone: string | null;
  email: string | null;
  pan: string | null;
  aadhaar: string | null;
  city: string | null;
  state: string | null;
  dealerName: string | null;
};

// Aadhaar is sensitive — only ever show the last 4 digits for verification.
const maskAadhaar = (a: string) => `•••• •••• ${a.replace(/\s/g, "").slice(-4)}`;

// Icon-chip detail line shared by the search result + the selected card.
function CustomerDetails({ h }: { h: CustomerHit }) {
  const rows = [
    h.phone ? { icon: Phone, text: h.phone } : null,
    h.email ? { icon: Mail, text: h.email } : null,
    h.city || h.state ? { icon: MapPin, text: [h.city, h.state].filter(Boolean).join(", ") } : null,
    h.pan ? { icon: CreditCard, text: `PAN ${h.pan}` } : null,
    h.aadhaar ? { icon: CreditCard, text: `Aadhaar ${maskAadhaar(h.aadhaar)}` } : null,
  ].filter(Boolean) as { icon: typeof Phone; text: string }[];
  if (rows.length === 0)
    return <p className="mt-0.5 text-xs text-muted-foreground">No other details on file</p>;
  return (
    <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
      {rows.map((d, i) => {
        const Icon = d.icon;
        return (
          <span key={i} className="inline-flex items-center gap-1">
            <Icon className="size-3 shrink-0" />
            {d.text}
          </span>
        );
      })}
    </div>
  );
}

// Pick an existing customer by global search, or add a new one.
export function CustomerPicker({
  value,
  onPick,
}: {
  value: CustomerHit | null;
  onPick: (c: CustomerHit | null) => void;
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
      onPick(data);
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
      <div className="flex items-start justify-between gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/5 p-3">
        <div className="min-w-0">
          <span className="flex items-center gap-2">
            <Check className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span className="font-medium">{value.customerName}</span>
            {value.dealerName && (
              <span className="text-[11px] text-muted-foreground">· via {value.dealerName}</span>
            )}
          </span>
          <CustomerDetails h={value} />
        </div>
        <Button size="sm" variant="ghost" className="shrink-0" onClick={() => onPick(null)}>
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
        <Input className="pl-8" placeholder="Search by name, phone or email…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {q.trim().length >= 2 && (
        <div className="overflow-hidden rounded-lg border">
          {searching ? (
            <p className="px-3 py-2 text-xs text-muted-foreground">Searching…</p>
          ) : hits.length === 0 ? (
            <p className="px-3 py-2 text-xs text-muted-foreground">No match.</p>
          ) : (
            <ul className="max-h-72 divide-y overflow-auto">
              {hits.map((h) => (
                <li key={h.id}>
                  <button
                    type="button"
                    className="w-full px-3 py-2 text-left hover:bg-muted/40"
                    onClick={() => onPick(h)}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-medium">{h.customerName}</span>
                      {h.dealerName && (
                        <span className="shrink-0 text-[11px] text-muted-foreground">
                          via {h.dealerName}
                        </span>
                      )}
                    </div>
                    <CustomerDetails h={h} />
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
