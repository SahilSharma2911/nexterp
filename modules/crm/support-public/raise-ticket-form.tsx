"use client";

import { useState } from "react";
import Link from "next/link";
import {
  BatteryCharging, Car, CheckCircle2, ClipboardList, FileText, HelpCircle, Landmark, MessageCircleQuestion,
  PlugZap, Smartphone, Truck, UserRound, Wrench,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { CUSTOMER_TOPICS, type CustomerTopicKey } from "@/lib/complaint-rules";
import { TicketAttachments } from "@/modules/crm/complaints/ticket-attachments";
import type { Attachment } from "@/modules/crm/complaints/schema";

const TOPIC_ICON: Record<CustomerTopicKey, React.ElementType> = {
  PRODUCT_INFO: MessageCircleQuestion, BOOKING_PAYMENT: ClipboardList, FINANCE: Landmark, DOCUMENTS: FileText,
  DELIVERY: Truck, VEHICLE: Car, BATTERY: BatteryCharging, CHARGING: PlugZap, APP: Smartphone, SERVICE: Wrench,
  DEALER: UserRound, OTHER: HelpCircle,
};

type Errors = Partial<Record<"name" | "mobile" | "email" | "topic" | "subject" | "form", string>>;

function Field({ id, label, error, hint, children }: { id: string; label: string; error?: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error ? <p id={`${id}-err`} className="text-sm font-medium text-destructive">{error}</p> : hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

export function RaiseTicketForm() {
  const [f, setF] = useState({
    name: "", mobile: "", email: "", topic: "" as CustomerTopicKey | "", reference: "", subject: "", description: "",
    urgent: false, consent: true, website: "",
  });
  const [files, setFiles] = useState<Attachment[]>([]);
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ ticket: string; mobile: string } | null>(null);

  function validate(): Errors {
    const e: Errors = {};
    if (f.name.trim().length < 2) e.name = "Enter your name.";
    if (f.mobile.replace(/\D/g, "").slice(-10).length !== 10) e.mobile = "Enter your 10-digit mobile number.";
    if (f.email && !/^\S+@\S+\.\S+$/.test(f.email)) e.email = "Enter a valid email, or leave it blank.";
    if (!f.topic) e.topic = "Pick what your issue is about.";
    if (f.subject.trim().length < 3) e.subject = "Tell us the issue in a few words.";
    return e;
  }

  async function submit(ev: React.FormEvent) {
    ev.preventDefault();
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) {
      document.getElementById(`s-${Object.keys(e)[0]}`)?.focus();
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/public/support/tickets", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...f, email: f.email || null, reference: f.reference || null, description: f.description || null, attachments: files }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrors({ form: data.message || "Something went wrong — please try again." });
        return;
      }
      setDone({ ticket: data.ticket, mobile: f.mobile });
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch {
      setErrors({ form: "We couldn't reach the server. Check your connection and try again." });
    } finally {
      setBusy(false);
    }
  }

  if (done)
    return (
      <Card>
        <CardContent className="space-y-4 py-8 text-center">
          <CheckCircle2 className="mx-auto size-12 text-emerald-600" />
          <h1 className="text-2xl font-bold tracking-tight">We&apos;ve got your request</h1>
          <p className="text-muted-foreground">Your ticket number is</p>
          <p className="font-mono text-3xl font-bold text-primary">{done.ticket}</p>
          <p className="mx-auto max-w-md text-sm text-muted-foreground">
            Keep this number. Our team will contact you on {done.mobile}. You can check progress any time with the ticket number and your mobile.
          </p>
          <div className="flex flex-wrap justify-center gap-2 pt-2">
            <Button asChild><Link href={`/support/track?ticket=${encodeURIComponent(done.ticket)}`}>Track this ticket</Link></Button>
            <Button variant="outline" onClick={() => { setDone(null); setF({ ...f, topic: "", reference: "", subject: "", description: "", urgent: false }); setFiles([]); }}>Raise another</Button>
          </div>
        </CardContent>
      </Card>
    );

  return (
    <form onSubmit={submit} noValidate className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">How can we help?</h1>
        <p className="mt-2 text-muted-foreground">Tell us about the problem or question — before you buy, while your booking is in progress, at delivery or after. You&apos;ll get a ticket number to track it.</p>
      </div>

      {errors.form && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm font-medium text-destructive">{errors.form}</p>}

      <Card>
        <CardContent className="space-y-4">
          <h2 className="text-base font-semibold">Your details</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="s-name" label="Full name" error={errors.name}>
              <Input id="s-name" autoComplete="name" value={f.name} aria-invalid={!!errors.name} aria-describedby={errors.name ? "s-name-err" : undefined} onChange={(e) => setF({ ...f, name: e.target.value })} />
            </Field>
            <Field id="s-mobile" label="Mobile number" error={errors.mobile} hint="The number you used for your enquiry or booking.">
              <Input id="s-mobile" type="tel" inputMode="numeric" autoComplete="tel" placeholder="10-digit mobile" value={f.mobile} aria-invalid={!!errors.mobile} aria-describedby={errors.mobile ? "s-mobile-err" : undefined} onChange={(e) => setF({ ...f, mobile: e.target.value })} />
            </Field>
            <Field id="s-email" label="Email (optional)" error={errors.email} hint="We send ticket updates by email.">
              <Input id="s-email" type="email" autoComplete="email" value={f.email} aria-invalid={!!errors.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
            </Field>
            <Field id="s-reference" label="Booking number or VIN (optional)" hint="e.g. BKG-2026-00012 — helps us find your vehicle faster.">
              <Input id="s-reference" value={f.reference} onChange={(e) => setF({ ...f, reference: e.target.value })} />
            </Field>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-4">
          <h2 id="s-topic-label" className="text-base font-semibold">What is it about?</h2>
          <div id="s-topic" tabIndex={-1} role="radiogroup" aria-labelledby="s-topic-label" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {CUSTOMER_TOPICS.map((t) => {
              const Icon = TOPIC_ICON[t.key];
              const on = f.topic === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => setF({ ...f, topic: t.key })}
                  className={cn(
                    "flex min-h-14 items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left text-sm font-medium transition-colors",
                    on ? "border-primary bg-primary/5 text-primary ring-1 ring-primary" : "bg-card hover:bg-muted/60",
                  )}
                >
                  <Icon className={cn("size-5 shrink-0", on ? "text-primary" : "text-muted-foreground")} />
                  {t.label}
                </button>
              );
            })}
          </div>
          {errors.topic && <p className="text-sm font-medium text-destructive">{errors.topic}</p>}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-4">
          <h2 className="text-base font-semibold">Tell us more</h2>
          <Field id="s-subject" label="Subject" error={errors.subject}>
            <Input id="s-subject" placeholder="e.g. Scooter not charging beyond 80%" value={f.subject} aria-invalid={!!errors.subject} onChange={(e) => setF({ ...f, subject: e.target.value })} />
          </Field>
          <Field id="s-desc" label="Details (optional)">
            <Textarea id="s-desc" rows={5} placeholder="What happened, since when, anything you've already tried…" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
          </Field>
          <div className="space-y-2">
            <Label>Photos or documents (optional)</Label>
            <TicketAttachments value={files} onChange={setFiles} max={5} endpoint="/api/public/support/upload" />
            <p className="text-xs text-muted-foreground">JPG, PNG, WebP or PDF, up to 5 MB each.</p>
          </div>
          <label className="flex items-start gap-3 rounded-lg border p-3 text-sm">
            <input type="checkbox" className="mt-0.5 size-4 accent-[var(--primary)]" checked={f.urgent} onChange={(e) => setF({ ...f, urgent: e.target.checked })} />
            <span><span className="font-medium">The vehicle can&apos;t be used, or it&apos;s a safety concern</span><span className="block text-muted-foreground">We&apos;ll treat it as urgent.</span></span>
          </label>
          <label className="flex items-start gap-3 text-sm">
            <input type="checkbox" className="mt-0.5 size-4 accent-[var(--primary)]" checked={f.consent} onChange={(e) => setF({ ...f, consent: e.target.checked })} />
            <span className="text-muted-foreground">Send me updates about this ticket on email and WhatsApp.</span>
          </label>
          {/* Honeypot: hidden from people, filled by bots. */}
          <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" value={f.website} onChange={(e) => setF({ ...f, website: e.target.value })} />
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">Already raised one? <Link href="/support/track" className="font-medium text-primary hover:underline">Track your ticket</Link></p>
        <Button type="submit" size="lg" disabled={busy}>{busy ? "Sending…" : "Submit ticket"}</Button>
      </div>
    </form>
  );
}
