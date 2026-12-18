"use client";

import { useEffect, useState } from "react";
import { FileText, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/axios";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { FileAttach } from "@/components/file-attach";
import { fmtDateTime } from "@/lib/format";
import {
  ADMIN_STEPS, DEALER_DOC_LABELS, DEALER_DOC_TYPES, DEALER_STATUS_LABELS, REASON_STEPS,
  REQUIRED_FOR_APPROVAL, type DealerStatus,
} from "@/lib/dealer-lifecycle";
import { dealerKeys } from "./queries";

type Lifecycle = {
  status: DealerStatus;
  next: DealerStatus[];
  canManage: boolean;
  isAdmin: boolean;
  events: { id: string; from: string | null; to: string; reason: string | null; by: string | null; at: string }[];
  documents: { id: string; type: string; name: string; url: string; uploadedBy: string | null; createdAt: string }[];
};

const STATUS_TONE: Partial<Record<DealerStatus, string>> = {
  ACTIVE: "border-emerald-300 text-emerald-700",
  APPROVED: "border-blue-300 text-blue-700",
  SUSPENDED: "border-amber-300 text-amber-700",
  INACTIVE: "border-slate-300 text-slate-600",
  TERMINATED: "border-rose-300 text-rose-700",
};

// Verb shown on the button for each target status.
const ACTION_LABEL: Record<DealerStatus, string> = {
  DRAFT: "Return for changes", SUBMITTED: "Submit for approval", UNDER_REVIEW: "Start review",
  APPROVED: "Approve", ACTIVE: "Activate", SUSPENDED: "Suspend", INACTIVE: "Deactivate", TERMINATED: "Terminate",
};

const errMsg = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong");

// Dealer onboarding workflow + documents (PRD §4.2). Only an ACTIVE dealer
// receives leads and can use its portal login.
export function DealerLifecycleCard({ dealerId, onChange }: { dealerId: string; onChange?: () => void }) {
  const qc = useQueryClient();
  const [d, setD] = useState<Lifecycle | null>(null);
  const [target, setTarget] = useState<DealerStatus | null>(null);
  const [reason, setReason] = useState("");
  const [docType, setDocType] = useState<string>("GST_CERTIFICATE");
  const [docUrl, setDocUrl] = useState<string | null>(null);

  useEffect(() => {
    api.get<Lifecycle>(`/dealers/${dealerId}/lifecycle`).then(({ data }) => setD(data)).catch(() => setD(null));
  }, [dealerId]);

  async function move(to: DealerStatus) {
    try {
      const { data } = await api.post<Lifecycle>(`/dealers/${dealerId}/lifecycle`, { to, reason: reason || null });
      setD(data); setTarget(null); setReason("");
      toast.success(`Dealer ${DEALER_STATUS_LABELS[to].toLowerCase()}`);
      // The status also flips the dealer's enabled flag — refresh the header/list.
      qc.invalidateQueries({ queryKey: dealerKeys.all });
      onChange?.();
    } catch (e) { toast.error(errMsg(e)); }
  }
  async function addDoc() {
    if (!docUrl) return;
    try {
      const name = decodeURIComponent(docUrl.split("/").pop() ?? DEALER_DOC_LABELS[docType]);
      const { data } = await api.post<Lifecycle>(`/dealers/${dealerId}/documents`, { type: docType, name, url: docUrl });
      setD(data); setDocUrl(null); toast.success("Document added");
    } catch (e) { toast.error(errMsg(e)); }
  }
  async function removeDoc(id: string) {
    try { const { data } = await api.delete<Lifecycle>(`/dealers/${dealerId}/documents?doc=${id}`); setD(data); } catch (e) { toast.error(errMsg(e)); }
  }

  if (!d) return null;
  const have = new Set(d.documents.map((x) => x.type));
  const missing = REQUIRED_FOR_APPROVAL.filter((t) => !have.has(t));

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <CardTitle className="text-sm">Approval &amp; status</CardTitle>
          <Badge variant="outline" className={STATUS_TONE[d.status]}>{DEALER_STATUS_LABELS[d.status]}</Badge>
        </CardHeader>
        <CardContent className="space-y-3">
          {d.status !== "ACTIVE" && (
            <p className="text-xs text-muted-foreground">Inactive dealers receive no leads and their portal logins are blocked until activated.</p>
          )}
          {d.canManage && d.next.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {d.next.map((to) => {
                const adminOnly = ADMIN_STEPS.has(to) && !d.isAdmin;
                return (
                  <Button
                    key={to}
                    size="sm"
                    variant={to === "TERMINATED" || to === "SUSPENDED" || to === "DRAFT" ? "outline" : "default"}
                    disabled={adminOnly}
                    title={adminOnly ? "Admins only" : undefined}
                    onClick={() => (REASON_STEPS.has(to) ? setTarget(to) : move(to))}
                  >
                    {ACTION_LABEL[to]}
                  </Button>
                );
              })}
            </div>
          )}
          {d.next.includes("APPROVED") && missing.length > 0 && (
            <p className="text-xs text-amber-600">Needed before approval: {missing.map((m) => DEALER_DOC_LABELS[m]).join(", ")}.</p>
          )}
          {target && (
            <div className="flex gap-2">
              <Input placeholder={`Why ${ACTION_LABEL[target].toLowerCase()}?`} value={reason} onChange={(e) => setReason(e.target.value)} />
              <Button size="sm" variant="destructive" disabled={!reason.trim()} onClick={() => move(target)}>{ACTION_LABEL[target]}</Button>
              <Button size="sm" variant="ghost" onClick={() => setTarget(null)}>Back</Button>
            </div>
          )}
          <ul className="divide-y text-sm">
            {d.events.map((e) => (
              <li key={e.id} className="py-1.5">
                <span className="font-medium">{e.from ? `${DEALER_STATUS_LABELS[e.from as DealerStatus] ?? e.from} → ` : ""}{DEALER_STATUS_LABELS[e.to as DealerStatus] ?? e.to}</span>
                {e.reason && <span className="text-muted-foreground"> · {e.reason}</span>}
                <span className="block text-[11px] text-muted-foreground">{fmtDateTime(e.at)}{e.by ? ` · ${e.by}` : ""}</span>
              </li>
            ))}
            {d.events.length === 0 && <li className="py-2 text-muted-foreground">No status changes recorded yet.</li>}
          </ul>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-sm">Documents</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          {d.canManage && (
            <div className="flex flex-wrap items-center gap-2">
              <Select value={docType} onValueChange={setDocType}>
                <SelectTrigger className="w-48"><SelectValue /></SelectTrigger>
                <SelectContent>{DEALER_DOC_TYPES.map((t) => <SelectItem key={t} value={t}>{DEALER_DOC_LABELS[t]}</SelectItem>)}</SelectContent>
              </Select>
              <FileAttach value={docUrl} onChange={setDocUrl} />
              <Button size="sm" disabled={!docUrl} onClick={addDoc}>Add</Button>
            </div>
          )}
          <ul className="divide-y text-sm">
            {d.documents.map((x) => (
              <li key={x.id} className="flex items-center justify-between gap-2 py-1.5">
                <a href={x.url} target="_blank" rel="noreferrer" className="flex min-w-0 items-center gap-1.5 text-primary hover:underline">
                  <FileText className="size-4 shrink-0" />
                  <span className="truncate">{DEALER_DOC_LABELS[x.type] ?? x.type} · {x.name}</span>
                </a>
                <span className="flex shrink-0 items-center gap-1 text-[11px] text-muted-foreground">
                  {fmtDateTime(x.createdAt)}
                  {d.canManage && <Button size="icon" variant="ghost" className="size-7" onClick={() => removeDoc(x.id)} aria-label="Remove document"><Trash2 className="size-3.5" /></Button>}
                </span>
              </li>
            ))}
            {d.documents.length === 0 && <li className="py-2 text-muted-foreground">No documents uploaded.</li>}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
