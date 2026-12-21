"use client";

import { useState } from "react";
import { CheckCircle2, Circle, FileText, MinusCircle, Trash2, XCircle } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/axios";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FileAttach } from "@/components/file-attach";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { fmtMoney, fmtDateTime } from "@/lib/format";
import { errMsg } from "@/modules/crm/use-crm-me";
import {
  BOOKING_DOC_LABELS, BOOKING_DOC_TYPES, FINANCE_LABELS, FINANCE_STATUSES, HANDOVER_ITEMS, INSURANCE_LABELS,
  KYC_ID_LABELS, KYC_ID_TYPES, KYC_LABELS, REGISTRATION_LABELS, REGISTRATION_STATUSES, SUBSIDY_LABELS,
  SUBSIDY_STATUSES, type StageState,
} from "@/lib/booking-pipeline";
import type { BookingFulfilment, FulfilStage } from "./schema";

const ICON: Record<StageState, React.ReactNode> = {
  done: <CheckCircle2 className="size-5 text-emerald-600" />,
  pending: <Circle className="size-5 text-muted-foreground" />,
  na: <MinusCircle className="size-5 text-muted-foreground/50" />,
  blocked: <XCircle className="size-5 text-rose-600" />,
};

const TONE: Record<string, string> = {
  VERIFIED: "border-emerald-200 bg-emerald-50 text-emerald-700",
  APPROVED: "border-emerald-200 bg-emerald-50 text-emerald-700",
  DISBURSED: "border-emerald-200 bg-emerald-50 text-emerald-700",
  ISSUED: "border-emerald-200 bg-emerald-50 text-emerald-700",
  REGISTERED: "border-emerald-200 bg-emerald-50 text-emerald-700",
  REJECTED: "border-rose-200 bg-rose-50 text-rose-700",
  SUBMITTED: "border-amber-200 bg-amber-50 text-amber-700",
  APPLIED: "border-amber-200 bg-amber-50 text-amber-700",
  UNDER_REVIEW: "border-amber-200 bg-amber-50 text-amber-700",
  PENDING: "border-amber-200 bg-amber-50 text-amber-700",
};
const StatusBadge = ({ code, label }: { code: string; label: string }) => (
  <Badge variant="outline" className={TONE[code] ?? ""}>{label}</Badge>
);

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return <div><p className="text-[11px] text-muted-foreground">{label}</p><p className="text-sm font-medium">{value ?? "—"}</p></div>;
}

/** The 8-stage booking → delivery tracker. */
export function PipelineTracker({ stages }: { stages: FulfilStage[] }) {
  return (
    <Card>
      <CardHeader><CardTitle className="text-sm">Booking to delivery</CardTitle></CardHeader>
      <CardContent>
        <ol className="grid gap-3 sm:grid-cols-4 lg:grid-cols-8">
          {stages.map((s) => (
            <li key={s.key} className="flex items-start gap-2 text-sm lg:flex-col lg:items-center lg:text-center">
              {ICON[s.state]}
              <span>
                <span className={s.state === "done" ? "font-medium" : s.state === "blocked" ? "font-medium text-rose-600" : "text-muted-foreground"}>{s.label}</span>
                {s.note && <span className="block text-[11px] text-muted-foreground">{s.note}</span>}
              </span>
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  );
}

type Props = { d: BookingFulfilment; onChange: (d: BookingFulfilment) => void };

function useSave(bookingId: string, onChange: Props["onChange"]) {
  const [saving, setSaving] = useState(false);
  async function save(body: Record<string, unknown>, ok: string) {
    setSaving(true);
    try {
      const { data } = await api.patch<BookingFulfilment>(`/crm/bookings/${bookingId}/pipeline`, body);
      onChange(data);
      toast.success(ok);
      return true;
    } catch (e) {
      toast.error(errMsg(e, "Couldn't save"));
      return false;
    } finally {
      setSaving(false);
    }
  }
  return { saving, save };
}

function Section({
  title, badge, editable, editing, setEditing, view, form,
}: {
  title: string; badge?: React.ReactNode; editable: boolean; editing: boolean;
  setEditing: (v: boolean) => void; view: React.ReactNode; form: React.ReactNode;
}) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
        <CardTitle className="flex items-center gap-2 text-sm">{title}{badge}</CardTitle>
        {editable && !editing && <Button size="sm" variant="outline" onClick={() => setEditing(true)}>Update</Button>}
      </CardHeader>
      <CardContent>{editing ? form : view}</CardContent>
    </Card>
  );
}

function Pick({ value, onChange, options, labels, id }: { value: string; onChange: (v: string) => void; options: readonly string[]; labels: Record<string, string>; id?: string }) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger id={id} className="w-full"><SelectValue /></SelectTrigger>
      <SelectContent>{options.map((o) => <SelectItem key={o} value={o}>{labels[o] ?? o}</SelectItem>)}</SelectContent>
    </Select>
  );
}

function FormRow({ children }: { children: React.ReactNode }) {
  return <div className="grid gap-3 sm:grid-cols-2">{children}</div>;
}
function F({ label, children, htmlFor }: { label: string; children: React.ReactNode; htmlFor?: string }) {
  return <div className="space-y-1.5"><Label htmlFor={htmlFor} className="text-xs">{label}</Label>{children}</div>;
}
function Actions({ saving, onCancel, onSave, label = "Save" }: { saving: boolean; onCancel: () => void; onSave: () => void; label?: string }) {
  return (
    <div className="mt-3 flex justify-end gap-2">
      <Button size="sm" variant="outline" onClick={onCancel}>Cancel</Button>
      <Button size="sm" disabled={saving} onClick={onSave}>{saving ? "Saving…" : label}</Button>
    </div>
  );
}
const num = (s: string) => (s.trim() === "" ? null : Number(s));

// ── KYC ─────────────────────────────────────────────────────────────────────
function KycSection({ d, onChange }: Props) {
  const p = d.pipeline;
  const { saving, save } = useSave(d.booking.id, onChange);
  const [editing, setEditing] = useState(false);
  const [f, setF] = useState({ idType: p.kycIdType ?? "AADHAAR", idNumber: "" });
  const [reject, setReject] = useState("");
  const hasIdDoc = d.documents.some((x) => x.type === "KYC_ID");
  const canSubmit = d.editable && (p.kycStatus === "PENDING" || p.kycStatus === "REJECTED");

  return (
    <Section
      title="Buyer KYC"
      badge={<StatusBadge code={p.kycStatus} label={KYC_LABELS[p.kycStatus]} />}
      editable={canSubmit}
      editing={editing}
      setEditing={setEditing}
      view={
        <div className="space-y-3">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="ID" value={p.kycIdType ? `${KYC_ID_LABELS[p.kycIdType]} · ${p.kycIdMasked ?? ""}` : "Not captured"} />
            <Field label="Verified by" value={p.kycVerifiedBy ? `${p.kycVerifiedBy} · ${fmtDateTime(p.kycVerifiedAt)}` : "—"} />
            {p.kycRemarks && <div className="sm:col-span-2"><Field label="Remarks" value={p.kycRemarks} /></div>}
          </div>
          {!hasIdDoc && p.kycStatus !== "VERIFIED" && (
            <p className="text-xs text-muted-foreground">Upload the ID proof under Documents, then submit KYC for verification.</p>
          )}
          {p.kycStatus === "SUBMITTED" && d.editable && d.canVerifyKyc && (
            <div className="flex flex-wrap items-end gap-2 border-t pt-3">
              <Button size="sm" disabled={saving} onClick={() => save({ section: "kyc", kycStatus: "VERIFIED" }, "KYC verified")}>Verify KYC</Button>
              <Input className="h-8 max-w-xs" placeholder="Reason, if rejecting" value={reject} onChange={(e) => setReject(e.target.value)} />
              <Button size="sm" variant="outline" disabled={saving || !reject.trim()} onClick={() => save({ section: "kyc", kycStatus: "REJECTED", remarks: reject }, "KYC rejected")}>Reject</Button>
            </div>
          )}
          {p.kycStatus === "SUBMITTED" && !d.canVerifyKyc && (
            <p className="text-xs text-muted-foreground">Waiting for the dealer owner / manager to verify.</p>
          )}
        </div>
      }
      form={
        <>
          <FormRow>
            <F label="ID type" htmlFor="kyc-type"><Pick id="kyc-type" value={f.idType} onChange={(v) => setF({ ...f, idType: v })} options={KYC_ID_TYPES} labels={KYC_ID_LABELS} /></F>
            <F label="ID number" htmlFor="kyc-no">
              <Input id="kyc-no" value={f.idNumber} placeholder={p.kycIdMasked ?? "Full number"} onChange={(e) => setF({ ...f, idNumber: e.target.value })} />
            </F>
          </FormRow>
          <p className="mt-2 text-[11px] text-muted-foreground">Only the last 4 digits are stored. Attach the ID proof under Documents before submitting.</p>
          <Actions
            saving={saving}
            onCancel={() => setEditing(false)}
            label="Submit for verification"
            onSave={async () => {
              if (await save({ section: "kyc", kycStatus: "SUBMITTED", idType: f.idType, idNumber: f.idNumber || null }, "KYC submitted")) setEditing(false);
            }}
          />
        </>
      }
    />
  );
}

// ── Purchase mode & finance ─────────────────────────────────────────────────
function FinanceSection({ d, onChange }: Props) {
  const p = d.pipeline;
  const { saving, save } = useSave(d.booking.id, onChange);
  const [editing, setEditing] = useState(false);
  const init = () => ({
    paymentMode: p.paymentMode, financeStatus: p.paymentMode === "FINANCE" ? p.financeStatus : "APPLIED",
    financier: p.financier ?? "", loanAmount: p.loanAmount?.toString() ?? "", downPayment: p.downPayment?.toString() ?? "",
    financeRef: p.financeRef ?? "", remarks: p.financeRemarks ?? "",
  });
  const [f, setF] = useState(init);
  const fin = p.paymentMode === "FINANCE";
  return (
    <Section
      title="Purchase & finance"
      badge={<StatusBadge code={fin ? p.financeStatus : "CASH"} label={fin ? `Loan · ${FINANCE_LABELS[p.financeStatus]}` : "Cash purchase"} />}
      editable={d.editable}
      editing={editing}
      setEditing={(v) => { setF(init()); setEditing(v); }}
      view={
        fin ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Financier" value={p.financier} />
            <Field label="Loan amount" value={p.loanAmount != null ? fmtMoney(p.loanAmount) : "—"} />
            <Field label="Down payment" value={p.downPayment != null ? fmtMoney(p.downPayment) : "—"} />
            <Field label="Application / sanction no." value={p.financeRef} />
            {p.financeRemarks && <div className="sm:col-span-2"><Field label="Remarks" value={p.financeRemarks} /></div>}
          </div>
        ) : <p className="text-sm text-muted-foreground">Customer is paying in full — no loan needed.</p>
      }
      form={
        <>
          <FormRow>
            <F label="Payment mode" htmlFor="pm"><Pick id="pm" value={f.paymentMode} onChange={(v) => setF({ ...f, paymentMode: v })} options={["CASH", "FINANCE"]} labels={{ CASH: "Cash / full payment", FINANCE: "Loan / finance" }} /></F>
            {f.paymentMode === "FINANCE" && (
              <F label="Loan status" htmlFor="fs"><Pick id="fs" value={f.financeStatus} onChange={(v) => setF({ ...f, financeStatus: v })} options={FINANCE_STATUSES.filter((x) => x !== "NOT_REQUIRED")} labels={FINANCE_LABELS} /></F>
            )}
          </FormRow>
          {f.paymentMode === "FINANCE" && (
            <div className="mt-3 space-y-3">
              <FormRow>
                <F label="Financier / bank" htmlFor="fin"><Input id="fin" value={f.financier} onChange={(e) => setF({ ...f, financier: e.target.value })} /></F>
                <F label="Application / sanction no." htmlFor="fref"><Input id="fref" value={f.financeRef} onChange={(e) => setF({ ...f, financeRef: e.target.value })} /></F>
                <F label="Loan amount" htmlFor="la"><Input id="la" type="number" min={0} value={f.loanAmount} onChange={(e) => setF({ ...f, loanAmount: e.target.value })} /></F>
                <F label="Down payment" htmlFor="dp"><Input id="dp" type="number" min={0} value={f.downPayment} onChange={(e) => setF({ ...f, downPayment: e.target.value })} /></F>
              </FormRow>
              <F label={f.financeStatus === "REJECTED" ? "Reason for rejection" : "Remarks"} htmlFor="frm"><Input id="frm" value={f.remarks} onChange={(e) => setF({ ...f, remarks: e.target.value })} /></F>
            </div>
          )}
          <Actions
            saving={saving}
            onCancel={() => setEditing(false)}
            onSave={async () => {
              const cash = f.paymentMode === "CASH";
              const ok = await save({
                section: "finance", paymentMode: f.paymentMode, financeStatus: cash ? "NOT_REQUIRED" : f.financeStatus,
                financier: f.financier || null, loanAmount: num(f.loanAmount), downPayment: num(f.downPayment),
                financeRef: f.financeRef || null, remarks: f.remarks || null,
              }, "Finance updated");
              if (ok) setEditing(false);
            }}
          />
        </>
      }
    />
  );
}

// ── Insurance ───────────────────────────────────────────────────────────────
function InsuranceSection({ d, onChange }: Props) {
  const p = d.pipeline;
  const { saving, save } = useSave(d.booking.id, onChange);
  const [editing, setEditing] = useState(false);
  const init = () => ({ insurer: p.insurer ?? "", policyNo: p.policyNo ?? "", premium: p.insurancePremium?.toString() ?? "", validTill: p.insuranceValidTill?.slice(0, 10) ?? "" });
  const [f, setF] = useState(init);
  return (
    <Section
      title="Insurance"
      badge={<StatusBadge code={p.insuranceStatus} label={INSURANCE_LABELS[p.insuranceStatus]} />}
      editable={d.editable}
      editing={editing}
      setEditing={(v) => { setF(init()); setEditing(v); }}
      view={
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Insurer" value={p.insurer} />
          <Field label="Policy no." value={p.policyNo} />
          <Field label="Premium" value={p.insurancePremium != null ? fmtMoney(p.insurancePremium) : "—"} />
          <Field label="Valid till" value={p.insuranceValidTill ? p.insuranceValidTill.slice(0, 10) : "—"} />
        </div>
      }
      form={
        <>
          <FormRow>
            <F label="Insurer" htmlFor="ins"><Input id="ins" value={f.insurer} onChange={(e) => setF({ ...f, insurer: e.target.value })} /></F>
            <F label="Policy no." htmlFor="pol"><Input id="pol" value={f.policyNo} onChange={(e) => setF({ ...f, policyNo: e.target.value })} /></F>
            <F label="Premium" htmlFor="prem"><Input id="prem" type="number" min={0} value={f.premium} onChange={(e) => setF({ ...f, premium: e.target.value })} /></F>
            <F label="Valid till" htmlFor="vt"><Input id="vt" type="date" value={f.validTill} onChange={(e) => setF({ ...f, validTill: e.target.value })} /></F>
          </FormRow>
          <Actions
            saving={saving}
            onCancel={() => setEditing(false)}
            label="Save — policy issued"
            onSave={async () => {
              const ok = await save({
                section: "insurance", insuranceStatus: "ISSUED", insurer: f.insurer || null, policyNo: f.policyNo || null,
                premium: num(f.premium), validTill: f.validTill || null,
              }, "Insurance recorded");
              if (ok) setEditing(false);
            }}
          />
        </>
      }
    />
  );
}

// ── Registration (RTO) ──────────────────────────────────────────────────────
function RegistrationSection({ d, onChange }: Props) {
  const p = d.pipeline;
  const { saving, save } = useSave(d.booking.id, onChange);
  const [editing, setEditing] = useState(false);
  const init = () => ({
    registrationStatus: p.registrationStatus === "NOT_STARTED" ? "APPLIED" : p.registrationStatus,
    rtoApplicationNo: p.rtoApplicationNo ?? "", registrationNo: p.registrationNo ?? "", registeredAt: p.registeredAt?.slice(0, 10) ?? "",
  });
  const [f, setF] = useState(init);
  return (
    <Section
      title="Registration (RTO)"
      badge={<StatusBadge code={p.registrationStatus} label={REGISTRATION_LABELS[p.registrationStatus]} />}
      editable={d.editable}
      editing={editing}
      setEditing={(v) => { setF(init()); setEditing(v); }}
      view={
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="RTO application no." value={p.rtoApplicationNo} />
          <Field label="Registration no." value={p.registrationNo} />
          <Field label="Registered on" value={p.registeredAt ? p.registeredAt.slice(0, 10) : "—"} />
        </div>
      }
      form={
        <>
          <FormRow>
            <F label="Status" htmlFor="rs"><Pick id="rs" value={f.registrationStatus} onChange={(v) => setF({ ...f, registrationStatus: v })} options={REGISTRATION_STATUSES} labels={REGISTRATION_LABELS} /></F>
            <F label="RTO application no." htmlFor="rto"><Input id="rto" value={f.rtoApplicationNo} onChange={(e) => setF({ ...f, rtoApplicationNo: e.target.value })} /></F>
            {f.registrationStatus === "REGISTERED" && (
              <>
                <F label="Registration no." htmlFor="rn"><Input id="rn" value={f.registrationNo} placeholder="MH12AB1234" onChange={(e) => setF({ ...f, registrationNo: e.target.value })} /></F>
                <F label="Registered on" htmlFor="rd"><Input id="rd" type="date" value={f.registeredAt} onChange={(e) => setF({ ...f, registeredAt: e.target.value })} /></F>
              </>
            )}
          </FormRow>
          <Actions
            saving={saving}
            onCancel={() => setEditing(false)}
            onSave={async () => {
              const ok = await save({
                section: "registration", registrationStatus: f.registrationStatus, rtoApplicationNo: f.rtoApplicationNo || null,
                registrationNo: f.registrationNo || null, registeredAt: f.registeredAt || null,
              }, "Registration updated");
              if (ok) setEditing(false);
            }}
          />
        </>
      }
    />
  );
}

// ── EV subsidy ──────────────────────────────────────────────────────────────
function SubsidySection({ d, onChange }: Props) {
  const p = d.pipeline;
  const { saving, save } = useSave(d.booking.id, onChange);
  const [editing, setEditing] = useState(false);
  const init = () => ({
    subsidyApplicable: p.subsidyApplicable, subsidyStatus: p.subsidyApplicable ? p.subsidyStatus : "PENDING",
    subsidyScheme: p.subsidyScheme ?? "", subsidyAmount: p.subsidyAmount?.toString() ?? "", subsidyRef: p.subsidyRef ?? "",
  });
  const [f, setF] = useState(init);
  return (
    <Section
      title="EV subsidy / incentive"
      badge={<StatusBadge code={p.subsidyStatus} label={SUBSIDY_LABELS[p.subsidyStatus]} />}
      editable={d.editable}
      editing={editing}
      setEditing={(v) => { setF(init()); setEditing(v); }}
      view={
        p.subsidyApplicable ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Scheme" value={p.subsidyScheme} />
            <Field label="Amount" value={p.subsidyAmount != null ? fmtMoney(p.subsidyAmount) : "—"} />
            <Field label="Claim / reference no." value={p.subsidyRef} />
          </div>
        ) : <p className="text-sm text-muted-foreground">Not marked as subsidy-eligible.</p>
      }
      form={
        <>
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={f.subsidyApplicable} onCheckedChange={(c) => setF({ ...f, subsidyApplicable: c === true })} />
            This booking is eligible for a subsidy / incentive
          </label>
          {f.subsidyApplicable && (
            <div className="mt-3">
              <FormRow>
                <F label="Scheme" htmlFor="ss"><Input id="ss" value={f.subsidyScheme} placeholder="e.g. PM E-DRIVE" onChange={(e) => setF({ ...f, subsidyScheme: e.target.value })} /></F>
                <F label="Status" htmlFor="sst"><Pick id="sst" value={f.subsidyStatus} onChange={(v) => setF({ ...f, subsidyStatus: v })} options={SUBSIDY_STATUSES.filter((x) => x !== "NOT_APPLICABLE")} labels={SUBSIDY_LABELS} /></F>
                <F label="Amount" htmlFor="sa"><Input id="sa" type="number" min={0} value={f.subsidyAmount} onChange={(e) => setF({ ...f, subsidyAmount: e.target.value })} /></F>
                <F label="Claim / reference no." htmlFor="sr"><Input id="sr" value={f.subsidyRef} onChange={(e) => setF({ ...f, subsidyRef: e.target.value })} /></F>
              </FormRow>
            </div>
          )}
          <Actions
            saving={saving}
            onCancel={() => setEditing(false)}
            onSave={async () => {
              const ok = await save({
                section: "subsidy", subsidyApplicable: f.subsidyApplicable,
                subsidyStatus: f.subsidyApplicable ? f.subsidyStatus : "NOT_APPLICABLE",
                subsidyScheme: f.subsidyScheme || null, subsidyAmount: num(f.subsidyAmount), subsidyRef: f.subsidyRef || null,
              }, "Subsidy updated");
              if (ok) setEditing(false);
            }}
          />
        </>
      }
    />
  );
}

// ── Handover checklist ──────────────────────────────────────────────────────
function HandoverSection({ d, onChange }: Props) {
  const { saving, save } = useSave(d.booking.id, onChange);
  const c = d.pipeline.handoverChecklist;
  const done = HANDOVER_ITEMS.filter((i) => c[i.key]).length;
  const gaps = d.pipeline.gaps.filter((g) => g !== "handover checklist");
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
        <CardTitle className="flex items-center gap-2 text-sm">
          Handover checklist
          <Badge variant="outline" className={done === HANDOVER_ITEMS.length ? TONE.VERIFIED : ""}>{done}/{HANDOVER_ITEMS.length}</Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        {HANDOVER_ITEMS.map((i) => (
          <label key={i.key} className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={!!c[i.key]}
              disabled={!d.editable || saving}
              onCheckedChange={(v) => save({ section: "handover", checklist: { [i.key]: v === true } }, v ? `${i.label}` : "Unticked")}
            />
            {i.label}
          </label>
        ))}
        {gaps.length > 0 && (
          <p className="border-t pt-2 text-xs text-muted-foreground">Before handover, still pending: {gaps.join(", ")}.</p>
        )}
      </CardContent>
    </Card>
  );
}

// ── Documents ───────────────────────────────────────────────────────────────
function DocumentsSection({ d, onChange }: Props) {
  const [type, setType] = useState<string>("KYC_ID");
  const [url, setUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [remove, setRemove] = useState<string | null>(null);
  async function add() {
    if (!url) return;
    setBusy(true);
    try {
      const name = decodeURIComponent(url.split("/").pop() ?? BOOKING_DOC_LABELS[type]);
      const { data } = await api.post<BookingFulfilment>(`/crm/bookings/${d.booking.id}/documents`, { type, name, url });
      onChange(data); setUrl(null); toast.success("Document added");
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  }
  async function doRemove(docId: string) {
    try {
      const { data } = await api.delete<BookingFulfilment>(`/crm/bookings/${d.booking.id}/documents?doc=${docId}`);
      onChange(data); toast.success("Document removed");
    } catch (e) { toast.error(errMsg(e)); }
  }
  return (
    <Card>
      <CardHeader><CardTitle className="text-sm">Documents</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        {d.editable && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="w-48"><Pick value={type} onChange={setType} options={BOOKING_DOC_TYPES} labels={BOOKING_DOC_LABELS} /></div>
            <FileAttach value={url} onChange={setUrl} />
            <Button size="sm" disabled={!url || busy} onClick={add}>Add</Button>
          </div>
        )}
        {d.documents.length === 0 ? (
          <p className="text-sm text-muted-foreground">No documents yet.</p>
        ) : (
          <ul className="divide-y text-sm">
            {d.documents.map((x) => (
              <li key={x.id} className="flex items-center justify-between gap-2 py-2">
                <a href={x.url} target="_blank" rel="noreferrer" className="flex min-w-0 items-center gap-2 hover:underline">
                  <FileText className="size-4 shrink-0 text-muted-foreground" />
                  <span className="truncate">{BOOKING_DOC_LABELS[x.type] ?? x.type} · {x.name}</span>
                </a>
                <span className="flex shrink-0 items-center gap-2 text-[11px] text-muted-foreground">
                  {x.uploadedBy} · {fmtDateTime(x.createdAt)}
                  {d.editable && (
                    <Button size="icon" variant="ghost" className="size-7" aria-label="Remove document" onClick={() => setRemove(x.id)}>
                      <Trash2 className="size-3.5" />
                    </Button>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
      <ConfirmDialog
        open={!!remove}
        onOpenChange={(o) => !o && setRemove(null)}
        title="Remove this document?"
        description="The file is detached from the booking."
        confirmLabel="Remove"
        onConfirm={async () => { if (remove) await doRemove(remove); }}
      />
    </Card>
  );
}

export function PipelineSections(props: Props) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <KycSection {...props} />
      <FinanceSection {...props} />
      <InsuranceSection {...props} />
      <RegistrationSection {...props} />
      <SubsidySection {...props} />
      <HandoverSection {...props} />
      <div className="lg:col-span-2"><DocumentsSection {...props} /></div>
    </div>
  );
}
