"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Download, FileUp, UserPlus } from "lucide-react";
import { api } from "@/lib/axios";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent } from "@/components/ui/card";
import { Combobox } from "@/components/ui/combobox";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useDealerOptions } from "@/modules/dms/dealers/queries";
import { errMsg, useCrmMe } from "@/modules/crm/use-crm-me";
import { ModelPicker } from "@/modules/crm/model-picker";

// Add customers straight in (trusted / walk-in buyers): one at a time, or a
// CSV that is checked row by row before anything is saved.

type Values = {
  name: string; mobile: string; email: string; pinCode: string; altMobile: string;
  city: string; state: string; address: string; interestedModel: string; notes: string; consent: boolean;
};
const EMPTY: Values = { name: "", mobile: "", email: "", pinCode: "", altMobile: "", city: "", state: "", address: "", interestedModel: "", notes: "", consent: false };

// Same rules the server applies — shown as you type, enforced there.
function errorsOf(v: Values): Partial<Record<keyof Values, string>> {
  const e: Partial<Record<keyof Values, string>> = {};
  if (!v.name.trim()) e.name = "Name is required";
  if (v.mobile.replace(/\D/g, "").replace(/^(91|0)(?=\d{10}$)/, "").length !== 10) e.mobile = "Enter a valid 10-digit mobile number";
  if (!v.email.trim()) e.email = "Email is required";
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email.trim())) e.email = "Enter a valid email";
  if (!/^\d{6}$/.test(v.pinCode.trim())) e.pinCode = "Enter the 6-digit PIN code";
  if (v.altMobile.trim() && v.altMobile.replace(/\D/g, "").replace(/^(91|0)(?=\d{10}$)/, "").length !== 10) e.altMobile = "Alternate mobile must be 10 digits";
  return e;
}

export function AddCustomer() {
  const { data: me } = useCrmMe();
  const picksDealer = me?.level === "central" || me?.level === "region";
  const { data: dealers = [] } = useDealerOptions();
  const [dealerId, setDealerId] = useState("");

  const dealerPicker = picksDealer && (
    <div className="max-w-sm space-y-1.5">
      <Label>Buying from (dealership) *</Label>
      <Combobox
        options={dealers.map((d) => ({ value: d.id, label: d.name }))}
        value={dealerId}
        onChange={setDealerId}
        placeholder="Pick a dealership…"
        searchPlaceholder="Search dealerships…"
      />
    </div>
  );

  return (
    <Card>
      <CardContent className="pt-2">
        <Tabs defaultValue="one">
          <TabsList>
            <TabsTrigger value="one"><UserPlus /> One customer</TabsTrigger>
            <TabsTrigger value="csv"><FileUp /> Import from CSV</TabsTrigger>
          </TabsList>
          <TabsContent value="one" className="pt-2">
            <OneCustomer dealerPicker={dealerPicker} dealerId={picksDealer ? dealerId : null} needsDealer={picksDealer} />
          </TabsContent>
          <TabsContent value="csv" className="pt-2">
            <CsvImport dealerPicker={dealerPicker} dealerId={picksDealer ? dealerId : null} central={picksDealer} />
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}

function OneCustomer({ dealerPicker, dealerId, needsDealer }: { dealerPicker: React.ReactNode; dealerId: string | null; needsDealer: boolean }) {
  const router = useRouter();
  const [v, setV] = useState<Values>(EMPTY);
  const [touched, setTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const errors = errorsOf(v);
  const set = (k: keyof Values) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setV((x) => ({ ...x, [k]: e.target.value }));
  const show = (k: keyof Values) => (touched ? errors[k] : undefined);

  async function save() {
    setTouched(true);
    if (Object.keys(errors).length) return;
    if (needsDealer && !dealerId) { toast.error("Pick the dealership the customer is buying from."); return; }
    setSaving(true);
    try {
      const { data } = await api.post<{ customerId: string; code: string }>("/crm/customers", {
        ...v, altMobile: v.altMobile || null, city: v.city || null, state: v.state || null, address: v.address || null,
        interestedModel: v.interestedModel || null, notes: v.notes || null, dealerId: dealerId || null,
      });
      toast.success(`${data.code} added — you can make the quotation / booking now`);
      router.push(`/crm/customers/${data.customerId}`);
    } catch (e) {
      toast.error(errMsg(e));
      setSaving(false);
    }
  }

  const field = (k: keyof Values, label: string, props: React.ComponentProps<typeof Input> = {}) => (
    <div className="space-y-1.5">
      <Label htmlFor={`dc-${k}`}>{label}</Label>
      <Input id={`dc-${k}`} value={v[k] as string} onChange={set(k)} aria-invalid={!!show(k)} {...props} />
      {show(k) && <p className="text-xs text-destructive">{show(k)}</p>}
    </div>
  );

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">
        For a buyer who comes ready to purchase. They&apos;re added as a hot customer straight to the dealership, so you can go
        to the quotation and booking at once. Name, mobile, email and PIN code are needed for delivery and warranty.
      </p>
      {dealerPicker}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {field("name", "Full name *")}
        {field("mobile", "Mobile *", { inputMode: "tel", placeholder: "10-digit mobile" })}
        {field("email", "Email *", { type: "email" })}
        {field("pinCode", "PIN code *", { inputMode: "numeric", maxLength: 6 })}
        {field("city", "City")}
        {field("state", "State")}
        {field("altMobile", "Alternate mobile", { inputMode: "tel" })}
        <div className="space-y-1.5">
          <Label>Model they&apos;re buying</Label>
          <ModelPicker value={v.interestedModel} onChange={(m) => setV((x) => ({ ...x, interestedModel: m }))} />
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-1.5"><Label htmlFor="dc-address">Address</Label><Textarea id="dc-address" rows={2} value={v.address} onChange={set("address")} /></div>
        <div className="space-y-1.5"><Label htmlFor="dc-notes">Notes</Label><Textarea id="dc-notes" rows={2} placeholder="e.g. referred by an existing owner" value={v.notes} onChange={set("notes")} /></div>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <Checkbox checked={v.consent} onCheckedChange={(c) => setV((x) => ({ ...x, consent: c === true }))} />
        Customer agrees to updates on email and WhatsApp
      </label>
      <div className="flex gap-2">
        <Button disabled={saving} onClick={save}>{saving ? "Adding…" : "Add customer"}</Button>
        <Button asChild variant="outline"><Link href="/crm/customers">Cancel</Link></Button>
      </div>
    </div>
  );
}

type ImportRow = { line: number; name: string; mobile: string; status: "ready" | "added" | "error"; reason: string | null; customerId?: string; code?: string };
type ImportResult = { rows: ImportRow[]; ready: number; added: number; errors: number; missingColumns: string[] };

function CsvImport({ dealerPicker, dealerId, central }: { dealerPicker: React.ReactNode; dealerId: string | null; central: boolean }) {
  const [file, setFile] = useState<{ name: string; text: string } | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  async function run(dryRun: boolean) {
    if (!file) return;
    setBusy(true);
    try {
      const { data } = await api.post<ImportResult>("/crm/customers/import", { csv: file.text, dryRun, dealerId: dealerId || null });
      setResult(data);
      setDone(!dryRun);
      if (!dryRun) toast.success(`${data.added} customer${data.added === 1 ? "" : "s"} added`);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  async function pick(f: File | undefined) {
    setResult(null); setDone(false);
    if (!f) { setFile(null); return; }
    if (f.size > 1_000_000) { toast.error("The file is too big — up to 1 MB (about 500 customers)."); return; }
    setFile({ name: f.name, text: await f.text() });
  }

  const errorsCsv = () => {
    if (!result) return;
    const esc = (x: string) => `"${x.replace(/"/g, '""')}"`;
    const body = result.rows.filter((r) => r.status === "error").map((r) => [r.line, esc(r.name), esc(r.mobile), esc(r.reason ?? "")].join(","));
    const url = URL.createObjectURL(new Blob([["line,name,mobile,problem", ...body].join("\n")], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url; a.download = "customers-import-problems.csv"; a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <div className="space-y-1 text-sm text-muted-foreground">
        <p>One customer per row. Required columns: <b>name, mobile, email, pin_code</b>. Optional: alt_mobile, city, state, address, model, consent (yes/no), notes{central ? ", dealer_code" : ""}.</p>
        <p>Save from Excel as <b>CSV UTF-8</b>. Up to 500 customers per file. Nothing is saved until you check the file and confirm.</p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button asChild variant="outline" size="sm"><a href="/api/crm/customers/import" download><Download className="size-4" /> Download template</a></Button>
        <Input type="file" accept=".csv,text/csv" className="max-w-xs" onChange={(e) => pick(e.target.files?.[0])} />
      </div>
      {central && (
        <div className="space-y-1">
          {dealerPicker}
          <p className="text-xs text-muted-foreground">For rows without a dealer_code. A dealer_code on a row wins.</p>
        </div>
      )}
      <div className="flex gap-2">
        <Button variant="outline" disabled={!file || busy} onClick={() => run(true)}>{busy && !done ? "Checking…" : "Check file"}</Button>
        <Button disabled={!result || done || busy || result.ready === 0} onClick={() => run(false)}>
          {result && !done ? `Import ${result.ready} customer${result.ready === 1 ? "" : "s"}` : "Import"}
        </Button>
      </div>

      {result && result.missingColumns.length > 0 && (
        <p className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
          The file is missing the column{result.missingColumns.length === 1 ? "" : "s"} <b>{result.missingColumns.join(", ")}</b>. Use the template&apos;s header row.
        </p>
      )}
      {result && result.rows.length > 0 && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            {done ? <Badge variant="outline" className="border-emerald-200 bg-emerald-50 text-emerald-700">{result.added} added</Badge>
              : <Badge variant="outline" className="border-emerald-200 bg-emerald-50 text-emerald-700">{result.ready} ready</Badge>}
            {result.errors > 0 && <Badge variant="outline" className="border-rose-200 bg-rose-50 text-rose-700">{result.errors} can&apos;t be added</Badge>}
            {result.errors > 0 && <Button size="sm" variant="ghost" onClick={errorsCsv}><Download className="size-4" /> Problems as CSV</Button>}
          </div>
          <div className="max-h-[420px] overflow-auto rounded-lg border">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-muted">
                <tr className="text-left text-xs text-foreground/75">
                  <th className="px-3 py-2 font-semibold">Line</th>
                  <th className="px-3 py-2 font-semibold">Name</th>
                  <th className="px-3 py-2 font-semibold">Mobile</th>
                  <th className="px-3 py-2 font-semibold">Result</th>
                </tr>
              </thead>
              <tbody>
                {result.rows.map((r) => (
                  <tr key={r.line} className="border-t">
                    <td className="px-3 py-2 tabular-nums text-muted-foreground">{r.line}</td>
                    <td className="px-3 py-2">{r.name || "—"}</td>
                    <td className="px-3 py-2 tabular-nums">{r.mobile || "—"}</td>
                    <td className="px-3 py-2">
                      {r.status === "error" ? <span className="text-rose-700">{r.reason}</span>
                        : r.status === "added" ? <Link href={`/crm/customers/${r.customerId}`} className="text-primary hover:underline">Added · {r.code}</Link>
                        : <span className="text-emerald-700">Ready</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
