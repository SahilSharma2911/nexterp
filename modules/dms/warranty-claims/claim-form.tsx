"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import {
  CarFront,
  ShieldCheck,
  ShieldAlert,
  CheckCircle2,
  AlertTriangle,
  FileText,
  Send,
  Save,
  type LucideIcon,
} from "lucide-react";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Combobox } from "@/components/ui/combobox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { MultiImageUpload } from "@/components/multi-image-upload";
import { MultiFileUpload } from "@/components/multi-file-upload";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useWarrantyOptions } from "@/modules/dms/warranties/queries";
import { COMPONENT_LABELS } from "@/modules/dms/warranties/schema";
import { useFaultCodeOptions } from "@/modules/dms/fault-codes/queries";
import { fetchClaimJobDefaults } from "./api";
import {
  claimFormSchema,
  emptyClaim,
  CLAIM_TYPES,
  CLAIM_CATEGORIES,
  FAILURE_LOCATIONS,
  type ClaimFormValues,
  type ClaimEligibility,
} from "./schema";
import {
  useClaim,
  useCreateClaim,
  useUpdateClaim,
  usePreviewEligibility,
  useSubmitClaim,
} from "./queries";
import { ClaimLineItems } from "./claim-line-items";

const ROOT_CAUSES = [
  "Manufacturing Defect",
  "Component Failure",
  "Wear & Tear",
  "Software / Firmware",
  "Misuse / Accidental",
  "Unknown",
];

function numChange(onChange: (v: number) => void) {
  return (e: React.ChangeEvent<HTMLInputElement>) =>
    onChange(e.target.value === "" ? 0 : Number(e.target.value));
}
const d = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-GB") : "—");

export function ClaimForm({
  claimId,
  prefillWarrantyId,
  prefillJobCardId,
}: {
  claimId?: string;
  prefillWarrantyId?: string;
  prefillJobCardId?: string;
}) {
  const router = useRouter();
  const isEdit = !!claimId;
  const { data: existing, isLoading } = useClaim(claimId);
  const { data: warrantyOptions = [] } = useWarrantyOptions();
  const { data: faultCodes = [] } = useFaultCodeOptions();
  const create = useCreateClaim();
  const update = useUpdateClaim();
  const submit = useSubmitClaim();
  const preview = usePreviewEligibility();

  const [tab, setTab] = useState("info");
  const [elig, setElig] = useState<ClaimEligibility | null>(null);

  const form = useForm<ClaimFormValues>({
    resolver: zodResolver(claimFormSchema),
    defaultValues: {
      ...emptyClaim,
      warrantyId: prefillWarrantyId ?? "",
      jobCardId: prefillJobCardId ?? "",
    },
  });

  useEffect(() => {
    if (isEdit && existing) {
      form.reset({
        warrantyId: existing.warrantyId,
        jobCardId: existing.jobCardId ?? "",
        claimDate: existing.claimDate ? existing.claimDate.slice(0, 10) : "",
        claimType: existing.claimType ?? "Warranty",
        claimCategory: existing.claimCategory ?? "Component Failure",
        primaryCoverage: existing.primaryCoverage ?? "",
        rootCause: existing.rootCause ?? "",
        correction: existing.correction ?? "",
        technicianName: existing.technicianName ?? "",
        failureDate: existing.failureDate ? existing.failureDate.slice(0, 10) : "",
        failureOdometer: existing.failureOdometer,
        failureLocation: existing.failureLocation ?? "",
        incidentDate: existing.incidentDate ? existing.incidentDate.slice(0, 10) : "",
        faultCode: existing.faultCode ?? "",
        laborCode: existing.laborCode ?? "",
        diagnosis: existing.diagnosis ?? "",
        partsNeeded: existing.partsNeeded ?? "",
        evidence: existing.evidence,
        documents: existing.documents,
        description: existing.description ?? "",
        claimAmount: existing.claimAmount,
        expectedReimburseAt: existing.expectedReimburseAt
          ? existing.expectedReimburseAt.slice(0, 10)
          : "",
        remarks: existing.remarks ?? "",
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEdit, existing]);

  // Pre-populate a NEW claim from a job card.
  const prefilled = useRef(false);
  useEffect(() => {
    if (isEdit || !prefillJobCardId || prefilled.current) return;
    prefilled.current = true;
    fetchClaimJobDefaults(prefillJobCardId)
      .then((j) => {
        form.reset({
          ...form.getValues(),
          warrantyId: prefillWarrantyId || j.warrantyId || "",
          jobCardId: j.jobCardId,
          diagnosis: j.diagnosis ?? "",
          partsNeeded: j.partsNeeded ?? "",
          description: j.description ?? "",
          claimAmount: j.claimAmount,
          evidence: j.photos,
        });
        toast.success(`Pre-filled from ${j.jobCard}`);
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEdit, prefillJobCardId]);

  // Live eligibility + banner/job context — refreshes when warranty / fault /
  // failure-odometer change.
  const warrantyId = form.watch("warrantyId");
  const faultCode = form.watch("faultCode");
  const failureOdometer = form.watch("failureOdometer");
  useEffect(() => {
    if (!warrantyId) {
      setElig(null);
      return;
    }
    const t = setTimeout(() => {
      preview.mutate(
        { warrantyId, faultCode: faultCode || undefined, odometerKm: failureOdometer ?? null },
        { onSuccess: (r) => setElig(r) },
      );
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [warrantyId, faultCode, failureOdometer]);

  // Seed primary coverage from the resolved warranty once.
  useEffect(() => {
    if (elig && !form.getValues("primaryCoverage"))
      form.setValue("primaryCoverage", elig.coverage.component);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [elig]);

  // ── Vehicle-first selection ──────────────────────────────────────────────
  // Staff pick a VEHICLE (searchable by VIN / customer / model); the fault code
  // then decides which component coverage the claim is filed under. We resolve
  // the underlying warrantyId from (vehicle + fault component) automatically.
  const [vehicleId, setVehicleId] = useState("");

  // One row per covered vehicle, from the active-coverage list.
  const vehicleOpts = useMemo(() => {
    const seen = new Map<string, { value: string; label: string }>();
    for (const w of warrantyOptions) {
      if (!seen.has(w.vehicleId))
        seen.set(w.vehicleId, {
          value: w.vehicleId,
          label: `${w.vin} · ${w.customerName ?? "—"} · ${w.model}`,
        });
    }
    return [...seen.values()];
  }, [warrantyOptions]);

  const vehicleCoverages = useMemo(
    () => warrantyOptions.filter((w) => w.vehicleId === vehicleId),
    [warrantyOptions, vehicleId],
  );

  // Edit / prefill: if a warranty is already set, back-fill its vehicle.
  useEffect(() => {
    const wid = form.getValues("warrantyId");
    if (wid && !vehicleId) {
      const w = warrantyOptions.find((o) => o.id === wid);
      if (w) setVehicleId(w.vehicleId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [warrantyOptions, existing]);

  // Resolve warrantyId from the picked vehicle + the fault's component.
  const resolvedCoverage = useMemo(() => {
    if (!vehicleId || vehicleCoverages.length === 0) return null;
    const comp = faultCodes.find((o) => o.code === faultCode)?.component;
    return (
      (comp && vehicleCoverages.find((w) => w.component === comp)) ||
      vehicleCoverages.find((w) => w.component === "VEHICLE") ||
      vehicleCoverages[0] ||
      null
    );
  }, [vehicleId, vehicleCoverages, faultCodes, faultCode]);

  useEffect(() => {
    if (resolvedCoverage && resolvedCoverage.id !== form.getValues("warrantyId"))
      form.setValue("warrantyId", resolvedCoverage.id, { shouldValidate: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resolvedCoverage]);

  const pending = create.isPending || update.isPending || submit.isPending;

  async function save(): Promise<string | null> {
    const values = form.getValues();
    const ok = await form.trigger();
    if (!ok) {
      setTab("info");
      return null;
    }
    if (isEdit && claimId) {
      await update.mutateAsync({ id: claimId, values });
      return claimId;
    }
    const r = await create.mutateAsync(values);
    return r.id;
  }

  async function onSaveDraft() {
    const id = await save();
    if (id) router.push(`/dms/warranty-claims/${id}`);
  }

  async function onSubmitClaim() {
    const id = await save();
    if (!id) return;
    submit.mutate(id, { onSuccess: () => router.push(`/dms/warranty-claims/${id}`) });
  }

  if (isEdit && isLoading) return <Skeleton className="h-96 w-full" />;

  const v = form.watch();

  return (
    <Form {...form}>
      <form onSubmit={(e) => e.preventDefault()} className="space-y-5">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Claim Creation &amp; Documentation (EV)</h1>
            <p className="mt-0.5 text-sm text-muted-foreground">
              Create warranty claims with all required details and supporting
              documentation. Pre-populated from the job card.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={onSaveDraft} disabled={pending}>
              <Save className="size-4" /> Save Draft
            </Button>
            <Button type="button" onClick={onSubmitClaim} disabled={pending || !v.warrantyId}>
              <Send className="size-4" /> Submit Claim
            </Button>
          </div>
        </div>

        {/* Vehicle / job banner */}
        {elig && (
          <Card>
            <CardContent className="flex flex-wrap items-center gap-x-8 gap-y-3 p-4">
              <div className="flex items-center gap-3">
                <div className="relative flex size-14 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-slate-100 to-slate-200 dark:from-slate-800 dark:to-slate-900">
                  <CarFront className="size-7 text-slate-500" />
                  <span className="absolute bottom-0.5 left-0.5 rounded bg-emerald-500 px-1 text-[8px] font-bold text-white">EV</span>
                </div>
                <div>
                  <p className="flex items-center gap-2 font-bold">
                    {elig.job?.name ?? "No job card"}
                    <Badge variant="secondary" className="bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
                      In progress
                    </Badge>
                  </p>
                  <p className="text-sm">{elig.vehicle.model}</p>
                  <p className="font-mono text-xs text-muted-foreground">VIN: {elig.vehicle.vin}</p>
                </div>
              </div>
              <div className="grid flex-1 grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-4">
                <Banner label="Customer" value={elig.vehicle.customerName} />
                <Banner label="Odometer" value={elig.vehicle.odometerKm != null ? `${elig.vehicle.odometerKm.toLocaleString("en-IN")} km` : null} />
                <Banner label="Battery SoH" value={elig.vehicle.batterySoH != null ? `${elig.vehicle.batterySoH}%` : null} />
                <Banner label="Coverage" value={elig.coverage.component} />
              </div>
            </CardContent>
          </Card>
        )}

        <div className="grid gap-5 xl:grid-cols-3">
          {/* Main tabs */}
          <div className="xl:col-span-2">
            <Tabs value={tab} onValueChange={setTab}>
              <TabsList className="flex-wrap">
                <TabsTrigger value="info">Claim Information</TabsTrigger>
                <TabsTrigger value="parts">Parts &amp; Labor</TabsTrigger>
                <TabsTrigger value="docs">Documentation</TabsTrigger>
                <TabsTrigger value="review">Review &amp; Summary</TabsTrigger>
              </TabsList>

              {/* --- Claim Information --- */}
              <TabsContent value="info" className="mt-4 space-y-4">
                <Card>
                  <CardHeader><CardTitle className="text-sm">Claim details</CardTitle></CardHeader>
                  <CardContent className="grid gap-4 sm:grid-cols-3">
                    <FormField
                      control={form.control}
                      name="warrantyId"
                      render={() => (
                        <FormItem className="sm:col-span-3">
                          <FormLabel>Vehicle</FormLabel>
                          <FormControl>
                            <Combobox
                              options={vehicleOpts}
                              value={vehicleId}
                              onChange={setVehicleId}
                              placeholder="Select a vehicle…"
                              searchPlaceholder="Search VIN / customer / model…"
                              emptyText="No vehicle under active warranty"
                            />
                          </FormControl>
                          {vehicleId ? (
                            <FormDescription>
                              {resolvedCoverage
                                ? `Claiming under: ${COMPONENT_LABELS[resolvedCoverage.component] ?? resolvedCoverage.component} coverage${faultCode ? " (from the selected fault code)" : ""}.`
                                : "This vehicle has no active coverage to claim."}
                            </FormDescription>
                          ) : null}
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <SelectField form={form} name="claimType" label="Claim type" options={CLAIM_TYPES} />
                    <SelectField form={form} name="claimCategory" label="Claim category" options={CLAIM_CATEGORIES} />
                    <Field name="primaryCoverage" label="Primary coverage">
                      {(f) => <Input placeholder="e.g. Bumper-to-Bumper" {...f} value={f.value ?? ""} />}
                    </Field>
                    <Field name="description" label="Complaint description" className="sm:col-span-3">
                      {(f) => <Textarea rows={2} placeholder="Customer complaint…" {...f} value={f.value ?? ""} />}
                    </Field>
                    <Field name="failureDate" label="Failure date">
                      {(f) => <Input type="date" {...f} value={f.value ?? ""} />}
                    </Field>
                    <FormField
                      control={form.control}
                      name="failureOdometer"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Failure odometer</FormLabel>
                          <FormControl>
                            <Input
                              type="number"
                              min={0}
                              placeholder="km"
                              value={field.value ?? ""}
                              onChange={(e) => field.onChange(e.target.value === "" ? null : Number(e.target.value))}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <SelectField form={form} name="failureLocation" label="Failure location" options={FAILURE_LOCATIONS} />
                    <Field name="incidentDate" label="Incident date">
                      {(f) => <Input type="date" {...f} value={f.value ?? ""} />}
                    </Field>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader><CardTitle className="text-sm">Fault codes &amp; diagnosis</CardTitle></CardHeader>
                  <CardContent className="grid gap-4 sm:grid-cols-2">
                    <Field name="faultCode" label="Fault code">
                      {(f) => {
                        const opts = faultCodes.map((o) => ({
                          value: o.code,
                          label: `${o.code} · ${o.description}`,
                        }));
                        // Keep an existing / uncatalogued value selectable.
                        if (f.value && !opts.some((o) => o.value === f.value))
                          opts.unshift({ value: f.value, label: f.value });
                        return (
                          <Combobox
                            options={opts}
                            value={f.value ?? ""}
                            onChange={(code) => {
                              f.onChange(code);
                              const picked = faultCodes.find((o) => o.code === code);
                              // Auto-fill the coverage this fault maps to.
                              if (picked?.component)
                                form.setValue("primaryCoverage", picked.component);
                            }}
                            placeholder="Select a fault code…"
                            searchPlaceholder="Search code / description…"
                            emptyText="No fault code — add it in Fault Codes"
                          />
                        );
                      }}
                    </Field>
                    <Field name="laborCode" label="Labor code">
                      {(f) => <Input placeholder="Labor operation code" {...f} value={f.value ?? ""} />}
                    </Field>
                    {(() => {
                      const picked = faultCodes.find((o) => o.code === faultCode);
                      if (!picked) return null;
                      return (
                        <p className="text-xs text-muted-foreground sm:col-span-2">
                          <span className="font-medium text-foreground">
                            {picked.description}
                          </span>
                          {picked.component ? ` · Coverage: ${picked.component}` : ""}
                          {` · Severity: ${picked.severity}`}
                          {picked.eligibilityNote ? ` — ${picked.eligibilityNote}` : ""}
                        </p>
                      );
                    })()}
                    <Field name="technicianName" label="Technician name">
                      {(f) => <Input placeholder="e.g. Rakesh Kumar" {...f} value={f.value ?? ""} />}
                    </Field>
                    <SelectField form={form} name="rootCause" label="Root cause" options={ROOT_CAUSES} />
                    <Field name="diagnosis" label="Diagnosis" className="sm:col-span-2">
                      {(f) => <Textarea rows={3} placeholder="Technician's diagnosis…" {...f} value={f.value ?? ""} />}
                    </Field>
                    <Field name="correction" label="Correction / action taken" className="sm:col-span-2">
                      {(f) => <Input placeholder="e.g. Replace HV Battery Module" {...f} value={f.value ?? ""} />}
                    </Field>
                  </CardContent>
                </Card>
              </TabsContent>

              {/* --- Parts & Labor --- */}
              <TabsContent value="parts" className="mt-4 space-y-4">
                {isEdit && claimId ? (
                  <ClaimLineItems claimId={claimId} />
                ) : (
                  <Card>
                    <CardHeader><CardTitle className="text-sm">Parts &amp; labour</CardTitle></CardHeader>
                    <CardContent className="space-y-4">
                      <Field name="partsNeeded" label="Parts required (summary)">
                        {(f) => <Textarea rows={3} placeholder="e.g. HV Battery Module ×1, Module Seal Kit ×1" {...f} value={f.value ?? ""} />}
                      </Field>
                      <FormField
                        control={form.control}
                        name="claimAmount"
                        render={({ field }) => (
                          <FormItem className="max-w-xs">
                            <FormLabel>Claim amount (₹)</FormLabel>
                            <FormControl>
                              <Input type="number" step="0.01" min="0" value={field.value} onChange={numChange(field.onChange)} />
                            </FormControl>
                            <FormDescription>
                              Save the draft, then add itemised parts &amp; labour lines on the claim —
                              the amount recomputes from them.
                            </FormDescription>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </CardContent>
                  </Card>
                )}
              </TabsContent>

              {/* --- Documentation --- */}
              <TabsContent value="docs" className="mt-4 space-y-4">
                <Card>
                  <CardHeader><CardTitle className="text-sm">Supporting documentation</CardTitle></CardHeader>
                  <CardContent className="grid gap-4">
                    <Field name="evidence" label="Photo evidence">
                      {(f) => (
                        <MultiImageUpload
                          value={f.value ?? []}
                          onChange={f.onChange}
                        />
                      )}
                    </Field>
                    <Field name="documents" label="Documents">
                      {(f) => (
                        <MultiFileUpload
                          value={f.value ?? []}
                          onChange={f.onChange}
                          label="Upload documents (PDF, images, etc.)"
                          accept="application/pdf,image/*,.doc,.docx,.xls,.xlsx"
                        />
                      )}
                    </Field>
                    <Field name="remarks" label="Remarks">
                      {(f) => <Input placeholder="Optional…" {...f} value={f.value ?? ""} />}
                    </Field>
                  </CardContent>
                </Card>
              </TabsContent>

              {/* --- Review & Summary --- */}
              <TabsContent value="review" className="mt-4 space-y-4">
                <Card>
                  <CardHeader><CardTitle className="text-sm">Review &amp; summary</CardTitle></CardHeader>
                  <CardContent className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
                    <Review label="Claim type" value={v.claimType} />
                    <Review label="Category" value={v.claimCategory} />
                    <Review label="Primary coverage" value={v.primaryCoverage} />
                    <Review label="Fault code" value={v.faultCode} />
                    <Review label="Technician" value={v.technicianName} />
                    <Review label="Root cause" value={v.rootCause} />
                    <Review label="Correction" value={v.correction} />
                    <Review label="Failure odometer" value={v.failureOdometer != null ? `${v.failureOdometer} km` : null} />
                    <Review label="Claim amount" value={`₹${(v.claimAmount || 0).toLocaleString("en-IN")}`} />
                    <Review label="Documents" value={`${(v.documents ?? []).length} attached`} />
                    <Review label="Diagnosis" value={v.diagnosis} className="sm:col-span-2" />
                  </CardContent>
                </Card>
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="outline" onClick={() => router.back()}>Cancel</Button>
                  <Button type="button" variant="outline" onClick={onSaveDraft} disabled={pending}>
                    <Save className="size-4" /> Save Draft
                  </Button>
                  <Button type="button" onClick={onSubmitClaim} disabled={pending || !v.warrantyId}>
                    <Send className="size-4" /> Submit Claim
                  </Button>
                </div>
              </TabsContent>
            </Tabs>
          </div>

          {/* Right rail */}
          <div className="space-y-4">
            <EligibilitySummary elig={elig} loading={preview.isPending && !elig} hasWarranty={!!warrantyId} />
            <JobCardReference elig={elig} />
            <DocumentChecklist docs={v.documents ?? []} evidence={v.evidence ?? []} jobCard={!!elig?.job} />
          </div>
        </div>
      </form>
    </Form>
  );

  // Small typed field helper bound to this form.
  function Field({
    name,
    label,
    className,
    children,
  }: {
    name: keyof ClaimFormValues;
    label: string;
    className?: string;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    children: (field: any) => React.ReactNode;
  }) {
    return (
      <FormField
        control={form.control}
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        name={name as any}
        render={({ field }) => (
          <FormItem className={className}>
            <FormLabel>{label}</FormLabel>
            <FormControl>{children(field) as React.ReactElement}</FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
    );
  }
}

function SelectField({
  form,
  name,
  label,
  options,
}: {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  form: any;
  name: keyof ClaimFormValues;
  label: string;
  options: readonly string[];
}) {
  return (
    <FormField
      control={form.control}
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      name={name as any}
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      render={({ field }: any) => (
        <FormItem>
          <FormLabel>{label}</FormLabel>
          <FormControl>
            <Combobox
              options={options.map((o) => ({ value: o, label: o }))}
              value={field.value ?? ""}
              onChange={field.onChange}
              placeholder={`Select ${label.toLowerCase()}…`}
            />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

function Banner({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="text-[11px] text-muted-foreground">{label}</p>
      <p className="truncate text-sm font-medium">{value ?? "—"}</p>
    </div>
  );
}

function Review({ label, value, className }: { label: string; value: React.ReactNode; className?: string }) {
  return (
    <div className={className}>
      <p className="text-[11px] text-muted-foreground">{label}</p>
      <p className="text-sm font-medium">{value || "—"}</p>
    </div>
  );
}

const CHECK_LABELS: Record<string, string> = {
  active: "Warranty Active",
  period: "Time Within Limit",
  mileage: "Mileage Within Limit",
  battery: "Battery SoH",
  faultCode: "Fault Code Match",
  maintenance: "Maintenance Compliant",
};

function EligibilitySummary({
  elig,
  loading,
  hasWarranty,
}: {
  elig: ClaimEligibility | null;
  loading: boolean;
  hasWarranty: boolean;
}) {
  return (
    <Card>
      <CardHeader className="pb-2"><CardTitle className="text-sm">Eligibility summary</CardTitle></CardHeader>
      <CardContent>
        {!hasWarranty ? (
          <p className="py-4 text-sm text-muted-foreground">Pick a warranty to run the eligibility checks.</p>
        ) : loading || !elig ? (
          <Skeleton className="h-40 w-full" />
        ) : (
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <span className={`flex size-11 shrink-0 items-center justify-center rounded-full ${elig.eligible ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10" : "bg-rose-50 text-rose-600 dark:bg-rose-500/10"}`}>
                {elig.eligible ? <ShieldCheck className="size-6" /> : <ShieldAlert className="size-6" />}
              </span>
              <div>
                <p className={`font-bold ${elig.eligible ? "text-emerald-600" : "text-rose-600"}`}>
                  {elig.eligible ? "Eligible" : "Not eligible"}
                </p>
                <p className="text-xs text-muted-foreground">{elig.coverage.component}</p>
              </div>
            </div>
            <ul className="space-y-1.5">
              {elig.checks.map((c) => {
                const I: LucideIcon = c.status === "pass" ? CheckCircle2 : c.status === "fail" ? AlertTriangle : AlertTriangle;
                const cls = c.status === "pass" ? "text-emerald-600" : c.status === "fail" ? "text-rose-600" : "text-amber-500";
                return (
                  <li key={c.key} className="flex items-center justify-between text-sm">
                    <span className="flex items-center gap-1.5">
                      <I className={`size-4 ${cls}`} />
                      {CHECK_LABELS[c.key] ?? c.label}
                    </span>
                    <span className={c.status === "pass" ? "text-emerald-600" : c.status === "fail" ? "text-rose-600" : "text-amber-600"}>
                      {c.status === "pass" ? "Yes" : c.status === "fail" ? "No" : "Review"}
                    </span>
                  </li>
                );
              })}
            </ul>
            <div className={`flex items-start gap-2 rounded-lg border p-2.5 text-xs ${elig.eligible ? "border-emerald-300 bg-emerald-50 dark:border-emerald-500/30 dark:bg-emerald-500/10" : "border-amber-300 bg-amber-50 dark:border-amber-500/30 dark:bg-amber-500/10"}`}>
              {elig.eligible ? <CheckCircle2 className="mt-0.5 size-3.5 text-emerald-600" /> : <AlertTriangle className="mt-0.5 size-3.5 text-amber-600" />}
              <span>{elig.note}</span>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function JobCardReference({ elig }: { elig: ClaimEligibility | null }) {
  if (!elig?.job) return null;
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <CardTitle className="text-sm">Job card reference</CardTitle>
        <Button variant="outline" size="sm" asChild>
          <Link href={`/dms/job-cards/${elig.job.id}`}>View</Link>
        </Button>
      </CardHeader>
      <CardContent className="space-y-2">
        <Banner label="Job card no." value={elig.job.name} />
        <Banner label="Service date" value={d(elig.job.serviceDate)} />
        <Banner label="Odometer" value={elig.job.odometer != null ? `${elig.job.odometer.toLocaleString("en-IN")} km` : null} />
        <Banner label="Last service" value={d(elig.lastServiceAt)} />
      </CardContent>
    </Card>
  );
}

function DocumentChecklist({
  docs,
  evidence,
  jobCard,
}: {
  docs: string[];
  evidence: string[];
  jobCard: boolean;
}) {
  const items = [
    { label: "Job Card", ok: jobCard },
    { label: "Photos / Videos", ok: evidence.length > 0, count: evidence.length },
    { label: "Supporting Documents", ok: docs.length > 0, count: docs.length },
  ];
  return (
    <Card>
      <CardHeader className="pb-2"><CardTitle className="text-sm">Document checklist</CardTitle></CardHeader>
      <CardContent className="space-y-2">
        {items.map((it) => (
          <div key={it.label} className="flex items-center justify-between text-sm">
            <span className="flex items-center gap-2">
              <FileText className="size-4 text-muted-foreground" />
              {it.label}
            </span>
            {it.ok ? (
              <Badge variant="secondary" className="bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                {"count" in it && it.count ? `${it.count} attached` : "Attached"}
              </Badge>
            ) : (
              <span className="text-xs text-muted-foreground">—</span>
            )}
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
