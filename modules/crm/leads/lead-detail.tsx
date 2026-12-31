"use client";

import { BackLink } from "@/components/back-link";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { Activity, Building2, Check, Flame, Gauge, Trash2, UserCheck, X } from "lucide-react";
import { api } from "@/lib/axios";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { LeadEngagementPanel } from "@/modules/crm/engagement/lead-engagement";
import { LeadSalesPanel } from "@/modules/crm/sales/lead-sales";
import { LeadCommunications } from "@/modules/crm/engagement/lead-communications";
import { LeadHistory } from "./lead-history";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
import { VehicleThumb } from "@/components/vehicle-art";
import { InitialsAvatar, MissingDetailsNotice } from "@/modules/crm/ui";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Combobox } from "@/components/ui/combobox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { fmtDateTime } from "@/lib/format";
import { useDealerOptions } from "@/modules/dms/dealers/queries";
import { errMsg, useCrmMe } from "@/modules/crm/use-crm-me";
import { ModelPicker } from "@/modules/crm/model-picker";
import {
  ACCEPTANCE_LABELS,
  LEAD_STATUSES,
  STATUS_LABELS,
  TEMPERATURES,
  LOST_REASONS,
  type LeadDetail,
} from "./schema";

// Statuses a user picks by hand (the rest are set by routing / delivery).
const MANUAL_STATUSES = LEAD_STATUSES.filter((s) => !["NEW", "ASSIGNED", "ACCEPTED", "CONVERTED"].includes(s));

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <p className="text-[13px] font-semibold">{label}</p>
      <div className="mt-1 text-[13px] text-muted-foreground">{value ?? "—"}</div>
    </div>
  );
}


// What each temperature means, shown in the picker.
const TEMP_HINT: Record<string, string> = { HOT: "buying within 7 days", WARM: "within 30 days", COLD: "exploring" };

// Panels built as cards render flat inside a tab.
const FLAT =
  "pt-2 [&_[data-slot=card]]:shadow-none [&_[data-slot=card]]:ring-0 [&_[data-slot=card-header]]:px-0 [&_[data-slot=card-content]]:px-0";

// Tabs a link can open directly (?tab=…), e.g. from a test-drive or follow-up row.
const LEAD_TABS = ["activity", "followups", "testdrives", "sales", "messages", "qualification", "assignments"];

export function LeadDetailView({ leadId }: { leadId: string }) {
  const router = useRouter();
  const sp = useSearchParams();
  const startTab = LEAD_TABS.includes(sp.get("tab") ?? "") ? sp.get("tab")! : "activity";
  const { data: me } = useCrmMe();
  const { data: dealers = [] } = useDealerOptions();
  const [lead, setLead] = useState<LeadDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dealerId, setDealerId] = useState("");
  const [assignReason, setAssignReason] = useState("");
  const [addPin, setAddPin] = useState(false);
  const [lostReason, setLostReason] = useState("");
  const [pendingLost, setPendingLost] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  const [rejectNote, setRejectNote] = useState("");
  const [rejecting, setRejecting] = useState(false);
  const [people, setPeople] = useState<{ id: string; name: string }[]>([]);
  const [qual, setQual] = useState<LeadDetail["qualification"] | null>(null);

  const load = useCallback(() => {
    api
      .get<LeadDetail>(`/crm/leads/${leadId}`)
      .then(({ data }) => { setLead(data); setQual(data.qualification); })
      .catch((e) => setError(errMsg(e, "Lead not found")));
  }, [leadId]);
  useEffect(load, [load]);

  useEffect(() => {
    if (!lead?.dealerId || !me?.canAssignSalesperson) return;
    api.get<{ id: string; name: string }[]>(`/crm/salespeople?dealer=${lead.dealerId}`).then(({ data }) => setPeople(data)).catch(() => setPeople([]));
  }, [lead?.dealerId, me?.canAssignSalesperson]);

  const [modelEdit, setModelEdit] = useState(false);
  const [modelPick, setModelPick] = useState("");

  async function patch(body: Record<string, unknown>, ok = "Lead updated") {
    try {
      const { data } = await api.patch<LeadDetail>(`/crm/leads/${leadId}`, body);
      setLead(data);
      setQual(data.qualification);
      toast.success(ok);
      return true;
    } catch (e) {
      toast.error(errMsg(e, "Update failed"));
      return false;
    }
  }

  // Central, assigning an unassigned lead: offer to add its PIN to the dealer's coverage.
  const leadPin = lead?.customer.pinCode?.trim() ?? "";
  const showAddPin =
    me?.level === "central" && !!lead && !lead.dealerId && !!dealerId && !!lead.pinDealerIds &&
    /^\d{6}$/.test(leadPin) && !lead.pinDealerIds.includes(dealerId);

  async function assign() {
    if (!dealerId) return;
    try {
      const offerPin = showAddPin;
      const { data } = await api.post<LeadDetail & { pinAdded: string | null }>(`/crm/leads/${leadId}/assign`, {
        dealerId, reason: assignReason, addPinToCoverage: offerPin && addPin,
      });
      const name = dealers.find((d) => d.id === dealerId)?.name ?? "the dealer";
      setLead(data);
      setDealerId("");
      setAssignReason("");
      setAddPin(false);
      toast.success(
        data.pinAdded
          ? `Assigned to ${name} · PIN ${data.pinAdded} added to its coverage`
          : "Dealer assigned — waiting for acceptance",
      );
    } catch (e) {
      toast.error(errMsg(e, "Assign failed"));
    }
  }

  async function respond(accept: boolean) {
    try {
      const { data } = await api.post(`/crm/leads/${leadId}/respond`, { accept, note: rejectNote });
      if (!accept) {
        toast.success("Lead rejected — it has been offered to the next dealer");
        router.push("/crm/leads");
        return;
      }
      setLead(data as LeadDetail);
      toast.success("Lead accepted");
    } catch (e) {
      toast.error(errMsg(e));
    }
  }

  async function setSalesperson(userId: string | null) {
    try {
      const { data } = await api.put<LeadDetail>(`/crm/leads/${leadId}/salesperson`, { userId });
      setLead(data);
      toast.success(userId ? "Salesperson assigned" : "Salesperson cleared");
    } catch (e) {
      toast.error(errMsg(e));
    }
  }

  if (error) return <p className="rounded-lg border p-6 text-sm text-muted-foreground">{error}</p>;
  if (!lead || !qual) return <Skeleton className="h-64 w-full" />;

  const awaitingMe = lead.acceptanceStatus === "PENDING" && me?.canRespond && me.level !== "central";

  const kpis: StatItem[] = [
    { label: "Status", value: STATUS_LABELS[lead.status], icon: Activity, color: "blue", sub: `Since ${fmtDateTime(lead.createdAt).split(",")[0]}` },
    { label: "Lead score", value: lead.score, icon: Gauge, color: "violet", sub: lead.scoreBand },
    { label: "Temperature", value: lead.temperature ?? "Not set", icon: Flame, color: lead.temperature === "HOT" ? "rose" : lead.temperature === "WARM" ? "orange" : "teal" },
    {
      label: "Dealer", value: lead.dealer ?? "Unassigned", icon: Building2, color: "green",
      sub: lead.acceptanceStatus ? ACCEPTANCE_LABELS[lead.acceptanceStatus] ?? lead.acceptanceStatus : undefined,
    },
    { label: "Salesperson", value: lead.salesperson ?? "Not assigned", icon: UserCheck, color: "amber" },
  ];

  const salespersonPicker = (
    <Combobox
      options={people.map((p) => ({ value: p.id, label: p.name }))}
      value={lead.salespersonId ?? ""}
      onChange={(v) => setSalesperson(v || null)}
      placeholder="Pick a salesperson…"
      searchPlaceholder="Search team…"
    />
  );

  return (
    <div className="space-y-4">
      {awaitingMe && (
        <Card className="border-amber-300 bg-amber-50/60 dark:bg-amber-500/10">
          <CardContent className="space-y-3">
            <p className="text-sm font-medium">
              This lead was routed to your dealership{lead.assignedAt ? ` on ${fmtDateTime(lead.assignedAt)}` : ""}. Accept it to start working it, or reject it with a reason so it goes to another dealer.
            </p>
            {rejecting ? (
              <div className="space-y-2">
                <Textarea rows={2} placeholder="Why are you rejecting it? (e.g. out of our area, model not sold here)" value={rejectNote} onChange={(e) => setRejectNote(e.target.value)} />
                <div className="flex gap-2">
                  <Button variant="ghost" size="sm" onClick={() => setRejecting(false)}>Back</Button>
                  <Button variant="destructive" size="sm" disabled={!rejectNote.trim()} onClick={() => respond(false)}>Reject lead</Button>
                </div>
              </div>
            ) : (
              <div className="flex gap-2">
                <Button size="sm" onClick={() => respond(true)}><Check className="size-4" />Accept</Button>
                <Button size="sm" variant="outline" onClick={() => setRejecting(true)}><X className="size-4" />Reject</Button>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <BackLink fallbackHref="/crm/leads" fallbackLabel="Leads" />
        <div className="flex items-center gap-2">
          {/* Only converted leads are listed under Customers. */}
          {lead.customer.convertedAt ? (
            <Button asChild size="sm" variant="outline">
              <Link href={`/crm/customers/${lead.customer.id}`}><UserCheck className="size-4" /> Customer · {lead.customer.code}</Link>
            </Button>
          ) : (
            <Button asChild size="sm">
              <Link href={`/crm/leads/${lead.id}/convert`}><UserCheck className="size-4" /> Convert to customer</Link>
            </Button>
          )}
          <Button
            variant="outline"
            size="icon"
            className="size-8 text-destructive"
            title="Delete this lead (spam / invalid)"
            onClick={() => setConfirmDel(true)}
          >
            <Trash2 className="size-4" />
          </Button>
        </div>
      </div>

      <MissingDetailsNotice
        customer={{ name: lead.customer.name, mobile: lead.customer.mobile, email: lead.customer.email, pinCode: lead.customer.pinCode }}
        action={
          <Button asChild size="sm" variant="outline" className="bg-card">
            <Link href={lead.customer.convertedAt ? `/crm/customers/${lead.customer.id}/edit` : `/crm/leads/${lead.id}/convert`}>Add details</Link>
          </Button>
        }
      />

      <StatCards items={kpis} count={5} className="lg:grid-cols-5" />

      {/* Lead on the left (stays in view); controls and the work on it on the right. */}
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(320px,400px)_1fr]">
        <div className="space-y-7 rounded-xl bg-card ring-1 ring-foreground/12 shadow-xs p-5 lg:sticky lg:top-[88px] lg:max-h-[calc(100vh-104px)] lg:overflow-y-auto lg:p-6 [scrollbar-width:thin]">
          <section>
            <h2 className="mb-5 text-lg font-semibold">Lead detail</h2>
            <div className="grid grid-cols-2 gap-x-4 gap-y-5">
              <div className="col-span-2 flex items-center gap-3">
                <InitialsAvatar name={lead.customer.name} className="size-12 text-sm" />
                <div className="min-w-0">
                  {lead.customer.convertedAt ? (
                    <Link href={`/crm/customers/${lead.customer.id}`} className="block truncate font-semibold hover:text-primary hover:underline">
                      {lead.customer.name}
                    </Link>
                  ) : (
                    <span className="block truncate font-semibold">{lead.customer.name}</span>
                  )}
                  <p className="font-mono text-xs text-muted-foreground">{lead.name}</p>
                  {lead.customer.convertedAt ? (
                    <Badge variant="outline" className="mt-1 border-emerald-200 bg-emerald-50 text-[11px] text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-400">
                      Customer since {fmtDateTime(lead.customer.convertedAt).split(",")[0]} · {lead.customer.code}
                    </Badge>
                  ) : (
                    <Badge variant="outline" className="mt-1 text-[11px] text-muted-foreground">Not a customer yet</Badge>
                  )}
                </div>
              </div>
              <Field label="Mobile number" value={lead.customer.mobile} />
              <Field label="Email" value={<span className="break-all">{lead.customer.email ?? "—"}</span>} />
              <Field
                label="Lead status"
                value={
                  <span className="flex flex-wrap gap-1">
                    <Badge variant="outline" className="border-blue-200 bg-blue-50 text-blue-700">{STATUS_LABELS[lead.status]}</Badge>
                    {lead.acceptanceStatus && lead.acceptanceStatus !== "ACCEPTED" && (
                      <Badge variant="outline" className="border-amber-300 text-amber-700">{ACCEPTANCE_LABELS[lead.acceptanceStatus] ?? lead.acceptanceStatus}</Badge>
                    )}
                  </span>
                }
              />
              <Field label="City / PIN" value={[lead.customer.city, lead.customer.pinCode].filter(Boolean).join(" · ") || "—"} />
              <Field label="Source" value={lead.source} />
              <Field label="Priority" value={lead.priority} />
              <Field label="Brought in by" value={lead.origin === "DEALER" ? "Dealership" : "Seeka (central)"} />
              <Field label="Created" value={fmtDateTime(lead.createdAt)} />
              {lead.campaign && <Field label="Campaign" value={lead.campaign} />}
              {lead.referralName && <Field label="Referred by" value={lead.referralName} />}
              {lead.utm && <Field label="UTM" value={[lead.utm.source, lead.utm.medium, lead.utm.campaign].filter(Boolean).join(" / ")} />}
              {lead.lostReason && <Field label="Lost reason" value={lead.lostReason} />}
              {lead.message && <div className="col-span-2"><Field label="Message" value={<span className="whitespace-pre-line">{lead.message}</span>} /></div>}
            </div>
          </section>

          <section>
            <div className="mb-4 flex items-center justify-between gap-2 border-b pb-3">
              <h2 className="text-lg font-semibold">Vehicle interest</h2>
              {!modelEdit && (
                <Button size="sm" variant="outline" onClick={() => { setModelPick(lead.interestedModel ?? ""); setModelEdit(true); }}>
                  {lead.interestedModel ? "Change model" : "Set model"}
                </Button>
              )}
            </div>
            {modelEdit && (
              <div className="mb-3 space-y-2 rounded-xl border p-3">
                <Label>Model the customer wants</Label>
                <ModelPicker value={modelPick} onChange={setModelPick} />
                <p className="text-xs text-muted-foreground">Only models on Seeka&apos;s product list (Stock → Products) can be picked. The change is kept in the lead&apos;s history.</p>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    disabled={modelPick === (lead.interestedModel ?? "")}
                    onClick={async () => { if (await patch({ interestedModel: modelPick || null }, modelPick ? `Model set to ${modelPick}` : "Model cleared")) setModelEdit(false); }}
                  >Save</Button>
                  <Button size="sm" variant="ghost" onClick={() => setModelEdit(false)}>Cancel</Button>
                </div>
              </div>
            )}
            {lead.interestedModel ? (
              <div className="flex items-center gap-3 rounded-xl border p-3">
                <VehicleThumb model={lead.interestedModel} className="size-14" />
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{lead.interestedModel}</span>
                  {lead.purchaseTimeline && <span className="block text-xs text-muted-foreground">Buying {lead.purchaseTimeline}</span>}
                </span>
              </div>
            ) : (
              <p className="rounded-xl border border-dashed p-4 text-center text-sm text-muted-foreground">No model picked yet.</p>
            )}
            {lead.accessories.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {lead.accessories.map((a) => <Badge key={a} variant="outline" className="border-violet-200 bg-violet-50 font-medium text-violet-700">{a}</Badge>)}
              </div>
            )}
          </section>

        </div>

        <div className="min-w-0 rounded-xl bg-card ring-1 ring-foreground/12 shadow-xs p-5 lg:p-6">
          <section className="mb-6">
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-base font-semibold">Manage lead</h2>
              <span className="text-xs text-muted-foreground">Changes save as soon as you pick.</span>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">Status</Label>
                {lead.status === "CONVERTED" ? (
                  <div className="flex h-9 items-center gap-2 rounded-md border bg-muted/40 px-3 text-sm" title="Converted — the booking was delivered.">
                    <span className="size-2 rounded-full bg-emerald-500" /> Converted
                  </div>
                ) : (
                  <Select
                    value={pendingLost ? "LOST" : MANUAL_STATUSES.includes(lead.status) ? lead.status : undefined}
                    onValueChange={(v) => {
                      if (v === "LOST") { setPendingLost(true); return; }
                      setPendingLost(false);
                      patch({ status: v });
                    }}
                  >
                    <SelectTrigger className="w-full"><SelectValue placeholder={STATUS_LABELS[lead.status]} /></SelectTrigger>
                    <SelectContent>{MANUAL_STATUSES.map((s) => <SelectItem key={s} value={s}>{STATUS_LABELS[s]}</SelectItem>)}</SelectContent>
                  </Select>
                )}
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">Temperature</Label>
                <Select value={lead.temperature ?? ""} onValueChange={(v) => patch({ temperature: v })}>
                  <SelectTrigger className="w-full"><SelectValue placeholder="Set temperature" /></SelectTrigger>
                  <SelectContent>
                    {TEMPERATURES.map((t) => (
                      <SelectItem key={t} value={t}>
                        {t}
                        {TEMP_HINT[t] && <span className="text-xs text-muted-foreground"> · {TEMP_HINT[t]}</span>}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {me?.canAssignDealer && (
                <div className="space-y-1.5">
                  <Label className="text-xs text-muted-foreground">Dealer</Label>
                  <Combobox
                    options={dealers.filter((d) => d.id !== lead.dealerId).map((d) => ({ value: d.id, label: d.name }))}
                    value={dealerId}
                    onChange={setDealerId}
                    placeholder={lead.dealer ?? "Pick a dealer…"}
                    searchPlaceholder="Search dealers…"
                  />
                </div>
              )}

              {me?.canAssignSalesperson && lead.dealerId && (
                <div className="space-y-1.5">
                  <Label className="text-xs text-muted-foreground">Salesperson</Label>
                  {people.length > 0 ? (
                    salespersonPicker
                  ) : (
                    <div className="flex h-9 items-center rounded-md border bg-muted/40 px-3 text-sm text-muted-foreground">
                      No other logins yet
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Second step only when needed: why it was lost / why it moves dealer. */}
            {pendingLost && (
              <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-rose-200 bg-rose-50/60 p-3 dark:border-rose-500/30 dark:bg-rose-500/10">
                <span className="text-sm font-medium">Why was it lost?</span>
                <Select value={lostReason} onValueChange={setLostReason}>
                  <SelectTrigger className="w-56 bg-card"><SelectValue placeholder="Pick a reason" /></SelectTrigger>
                  <SelectContent>{LOST_REASONS.map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}</SelectContent>
                </Select>
                <Button
                  size="sm"
                  variant="destructive"
                  disabled={!lostReason}
                  onClick={async () => { if (await patch({ status: "LOST", lostReason }, "Marked lost")) setPendingLost(false); }}
                >
                  Mark lost
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setPendingLost(false)}>Cancel</Button>
              </div>
            )}
            {dealerId && (
              <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-primary/20 bg-primary/[0.04] p-3">
                <span className="text-sm font-medium">
                  {lead.dealer ? "Move to" : "Assign to"} {dealers.find((d) => d.id === dealerId)?.name}
                </span>
                {lead.dealer && (
                  <Input className="w-64 flex-1 bg-card" placeholder="Reason for reassigning" value={assignReason} onChange={(e) => setAssignReason(e.target.value)} />
                )}
                {showAddPin && (
                  <label className="flex items-center gap-2 text-sm">
                    <Checkbox checked={addPin} onCheckedChange={(v) => setAddPin(v === true)} />
                    Also add PIN {leadPin} to {dealers.find((d) => d.id === dealerId)?.name}&apos;s coverage
                  </label>
                )}
                <Button size="sm" onClick={assign} disabled={!!lead.dealer && !assignReason.trim()}>
                  {lead.dealer ? "Reassign" : "Assign"}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => { setDealerId(""); setAssignReason(""); setAddPin(false); }}>Cancel</Button>
              </div>
            )}
          </section>
          <Tabs defaultValue={startTab}>
            <TabsList className="w-full justify-start">
              <TabsTrigger value="activity">Activity</TabsTrigger>
              <TabsTrigger value="followups">Follow-ups</TabsTrigger>
              <TabsTrigger value="testdrives">Test drive</TabsTrigger>
              <TabsTrigger value="sales">Quotes &amp; booking</TabsTrigger>
              <TabsTrigger value="messages">Email</TabsTrigger>
              <TabsTrigger value="qualification">Qualification</TabsTrigger>
              <TabsTrigger value="assignments">History</TabsTrigger>
            </TabsList>

            <TabsContent value="activity" className="pt-2">
              <LeadEngagementPanel section="activities" leadId={lead.id} customerId={lead.customer.id} model={lead.interestedModel ?? ""} onChange={load} />
            </TabsContent>
            <TabsContent value="followups" className="pt-2">
              <LeadEngagementPanel section="followups" leadId={lead.id} customerId={lead.customer.id} model={lead.interestedModel ?? ""} onChange={load} />
            </TabsContent>
            <TabsContent value="testdrives" className="pt-2">
              <LeadEngagementPanel section="testdrives" leadId={lead.id} customerId={lead.customer.id} model={lead.interestedModel ?? ""} onChange={load} />
            </TabsContent>
            <TabsContent value="sales" className={FLAT}>
              <LeadSalesPanel leadId={lead.id} customerId={lead.customer.id} model={lead.interestedModel ?? ""} onChange={load} />
            </TabsContent>
            <TabsContent value="messages" className={FLAT}>
              <LeadCommunications leadId={lead.id} customerId={lead.customer.id} />
            </TabsContent>

            <TabsContent value="qualification" className="pt-2">
              <div className="grid gap-4 sm:grid-cols-2">
                {([
                  ["budgetRange", "Budget range"],
                  ["intendedUsage", "Intended usage"],
                  ["decisionMaker", "Purchase decision-maker"],
                  ["objections", "Objections"],
                ] as const).map(([k, label]) => (
                  <div key={k} className="space-y-2">
                    <Label>{label}</Label>
                    <Input value={qual[k] ?? ""} onChange={(e) => setQual({ ...qual, [k]: e.target.value })} />
                  </div>
                ))}
                <div className="space-y-2">
                  <Label>Finance needed?</Label>
                  <Select
                    value={qual.financeRequired == null ? "" : qual.financeRequired ? "yes" : "no"}
                    onValueChange={(v) => setQual({ ...qual, financeRequired: v === "yes" })}
                  >
                    <SelectTrigger className="w-full"><SelectValue placeholder="Not asked" /></SelectTrigger>
                    <SelectContent><SelectItem value="yes">Yes</SelectItem><SelectItem value="no">No</SelectItem></SelectContent>
                  </Select>
                </div>
                <div className="flex items-end">
                  <Button size="sm" variant="outline" className="border-primary/40 text-primary" onClick={() => patch(qual, "Qualification saved")}>Save qualification</Button>
                </div>
              </div>
            </TabsContent>

            <TabsContent value="assignments" className="pt-2">
              {/* Everything that happened on the lead: calls, messages, follow-ups, test drives, sales, routing, changes. */}
              <LeadHistory leadId={lead.id} />
            </TabsContent>
          </Tabs>
        </div>
      </div>

      <ConfirmDialog
        open={confirmDel}
        onOpenChange={setConfirmDel}
        title={<>Delete {lead.name}?</>}
        description={
          <>
            This permanently removes the lead and its follow-ups. Use this for
            spam / invalid leads only — a real lead with a booking can&apos;t be
            deleted (mark it Lost instead).
          </>
        }
        confirmLabel="Delete lead"
        onConfirm={async () => {
          try {
            await api.delete(`/crm/leads/${leadId}`);
            toast.success("Lead deleted");
            router.push("/crm/leads");
          } catch (e) {
            toast.error(errMsg(e, "Delete failed"));
          }
        }}
      />
    </div>
  );
}
