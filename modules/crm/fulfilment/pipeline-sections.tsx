"use client";

import { useState } from "react";
import { FileText, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/axios";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { FileAttach } from "@/components/file-attach";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { fmtMoney, fmtDateTime } from "@/lib/format";
import { errMsg } from "@/modules/crm/use-crm-me";
import {
  BOOKING_DOC_LABELS, BOOKING_DOC_TYPES, HANDOVER_ITEMS, INSURANCE_LABELS,
  KYC_ID_LABELS, KYC_ID_TYPES, KYC_LABELS, REGISTRATION_LABELS, REGISTRATION_STATUSES, SUBSIDY_LABELS,
  SUBSIDY_STATUSES,
} from "@/lib/booking-pipeline";
import type { BookingFulfilment, FulfilStage } from "./schema";
import { StageTracker } from "@/modules/crm/ui";
import { Actions, F, Field, FormRow, Pick, Section, StatusBadge, TONE, num, useSave, type Props } from "./section-kit";
import { PaymentFinanceSection } from "./payment-section";

/** The 8-stage booking → delivery tracker. */
export function PipelineTracker({ stages }: { stages: FulfilStage[] }) {
  return (
    <Card>
      <CardHeader><CardTitle className="text-sm">Booking to delivery</CardTitle></CardHeader>
      <CardContent><StageTracker stages={stages} /></CardContent>
    </Card>
  );
}

// ── KYC ─────────────────────────────────────────────────────────────────────
// The dealership uploads the buyer's documents it has already verified and marks
// the KYC complete — no one else verifies. A completed KYC locks its documents;
// the owner / manager or Seeka can reopen it with a reason.
function KycSection({ d, onChange }: Props) {
  const p = d.pipeline;
  const { saving, save } = useSave(d.booking.id, onChange);
  const [editing, setEditing] = useState(false);
  const [f, setF] = useState({ idType: p.kycIdType ?? "AADHAAR", idNumber: "" });
  const [reopen, setReopen] = useState("");
  const has = (t: string) => d.documents.some((x) => x.type === t);
  const done = p.kycStatus === "VERIFIED";
  const missing = [!has("KYC_ID") && "ID proof", !has("KYC_ADDRESS") && "address proof"].filter(Boolean) as string[];

  return (
    <Section
      title="Buyer KYC"
      badge={<StatusBadge code={done ? "VERIFIED" : "PENDING"} label={KYC_LABELS[p.kycStatus]} />}
      editable={d.editable && !done}
      editing={editing}
      setEditing={setEditing}
      view={
        <div className="space-y-3">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="ID" value={p.kycIdType ? `${KYC_ID_LABELS[p.kycIdType]} · ${p.kycIdMasked ?? ""}` : "Not captured"} />
            <Field label="Completed by" value={done && p.kycVerifiedBy ? `${p.kycVerifiedBy} · ${fmtDateTime(p.kycVerifiedAt)}` : "—"} />
            {p.kycRemarks && <div className="sm:col-span-2"><Field label="Remarks" value={p.kycRemarks} /></div>}
          </div>
          <ul className="space-y-1 text-xs">
            {([["KYC_ID", "ID proof", true], ["KYC_ADDRESS", "Address proof", true], ["PHOTO", "Photograph", false]] as const).map(([t, label, req]) => (
              <li key={t} className="flex items-center gap-2">
                <span className={has(t) ? "text-emerald-600" : req ? "text-rose-600" : "text-muted-foreground"}>{has(t) ? "✓" : "•"}</span>
                {label}{req ? "" : " (optional)"} — {has(t) ? "uploaded" : "upload under Documents below"}
              </li>
            ))}
          </ul>
          {done && d.editable && d.canVerifyKyc && (
            <div className="flex flex-wrap items-end gap-2 border-t pt-3">
              <Input className="h-8 max-w-xs" placeholder="Reason to reopen (to change a document)" value={reopen} onChange={(e) => setReopen(e.target.value)} />
              <Button size="sm" variant="outline" disabled={saving || !reopen.trim()} onClick={() => save({ section: "kyc", kycStatus: "PENDING", remarks: reopen }, "KYC reopened")}>Reopen KYC</Button>
            </div>
          )}
          {done && <p className="text-xs text-muted-foreground">KYC documents are locked while the KYC is complete.</p>}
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
          <p className="mt-2 text-xs text-muted-foreground">
            Only the last 4 digits are stored. Upload the verified ID proof and address proof under Documents, then mark complete.
            {missing.length > 0 && <span className="text-rose-600"> Still missing: {missing.join(", ")}.</span>}
          </p>
          <Actions
            saving={saving}
            onCancel={() => setEditing(false)}
            label="Mark KYC complete"
            onSave={async () => {
              if (await save({ section: "kyc", kycStatus: "VERIFIED", idType: f.idType, idNumber: f.idNumber || null }, "KYC complete")) setEditing(false);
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
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- hidden for now, kept for a later phase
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
        {/* Why the ERP won't release the vehicle yet — same rule as the delivery guard. */}
        {d.payment.deliveryBlock && (
          <p className="rounded-md border border-amber-200 bg-amber-50 p-2 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
            Delivery is on hold: {d.payment.deliveryBlock}.
          </p>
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
            <FileAttach value={url} onChange={setUrl} label="Attach file" />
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
                <span className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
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
      <div className="lg:col-span-2"><PaymentFinanceSection {...props} /></div>
      <InsuranceSection {...props} />
      <RegistrationSection {...props} />
      {/* EV subsidy hidden (client's call) — SubsidySection stays built for a later phase. */}
      <HandoverSection {...props} />
      <div className="lg:col-span-2"><DocumentsSection {...props} /></div>
    </div>
  );
}
