"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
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

// Aadhaar is sensitive — only ever show the last 4 digits.
const maskAadhaar = (a: string) => `•••• •••• ${a.replace(/\s/g, "").slice(-4)}`;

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

// Staff customer picker for the sale form — searches every customer by name /
// phone / email / PAN, shows the full profile on selection, and (when there's
// no match) links out to add a new customer.
export function StaffCustomerPicker({
  value,
  selected,
  onChange,
  addHref = "/selling/customers/new",
}: {
  value: string | null;
  selected?: CustomerHit | null;
  onChange: (c: CustomerHit | null) => void;
  addHref?: string;
}) {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<CustomerHit[]>([]);
  const [searching, setSearching] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (value) return;
    if (q.trim().length < 2) {
      setHits([]);
      return;
    }
    setSearching(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      try {
        const { data } = await api.get<CustomerHit[]>("/customers/search", { params: { q } });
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
  }, [q, value]);

  if (value && selected) {
    return (
      <div className="flex items-start justify-between gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/5 p-3">
        <div className="min-w-0">
          <span className="flex items-center gap-2">
            <Check className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span className="font-medium">{selected.customerName}</span>
            {selected.dealerName && (
              <span className="text-[11px] text-muted-foreground">· via {selected.dealerName}</span>
            )}
          </span>
          <CustomerDetails h={selected} />
        </div>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="shrink-0"
          onClick={() => {
            onChange(null);
            setQ("");
          }}
        >
          <X className="size-4" /> Change
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="relative">
        <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
        <Input
          className="pl-8"
          placeholder="Search by name, phone, email or PAN…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>
      {q.trim().length >= 2 && (
        <div className="overflow-hidden rounded-lg border">
          {searching ? (
            <p className="px-3 py-2 text-xs text-muted-foreground">Searching…</p>
          ) : hits.length === 0 ? (
            <div className="flex items-center justify-between gap-2 px-3 py-2">
              <span className="text-xs text-muted-foreground">No customer matches “{q}”.</span>
              <Button asChild type="button" size="sm" variant="outline">
                <Link href={addHref}>
                  <UserPlus className="size-4" /> Add customer
                </Link>
              </Button>
            </div>
          ) : (
            <ul className="max-h-72 divide-y overflow-auto">
              {hits.map((h) => (
                <li key={h.id}>
                  <button
                    type="button"
                    className="w-full px-3 py-2 text-left hover:bg-muted/40"
                    onClick={() => onChange(h)}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-medium">{h.customerName}</span>
                      {h.dealerName && (
                        <span className="shrink-0 text-[11px] text-muted-foreground">via {h.dealerName}</span>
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
      <Button asChild type="button" variant="outline" size="sm">
        <Link href={addHref}>
          <UserPlus className="size-4" /> Add new customer
        </Link>
      </Button>
    </div>
  );
}
