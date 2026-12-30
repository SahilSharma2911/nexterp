"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { api } from "@/lib/axios";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export type IdentityInitial = {
  color: string | null;
  chassisNo: string | null;
  keyNo: string | null;
  motorSerial: string | null;
  controllerSerial: string | null;
  inverterSerial: string | null;
  batterySerial: string | null;
  bmsSerial: string | null;
  chargerSerial: string | null;
  batterySoH: number | null;
  registrationNo: string | null;
  registrationStatus: string | null;
  rtoOffice: string | null;
  registeredAt: string | null;
  insurer: string | null;
  insurancePolicyNo: string | null;
  insuranceValidTill: string | null;
};

const REG_LABELS: Record<string, string> = {
  NOT_STARTED: "Not registered",
  APPLIED: "Applied to RTO",
  REGISTERED: "Registered",
};

const toDate = (iso: string | null) => (iso ? iso.slice(0, 10) : "");

export function PortalVehicleIdentityForm({
  vehicleId,
  backHref,
  rtoRequired,
  initial,
}: {
  vehicleId: string;
  backHref: string;
  rtoRequired: boolean;
  initial: IdentityInitial;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState({
    color: initial.color ?? "",
    chassisNo: initial.chassisNo ?? "",
    keyNo: initial.keyNo ?? "",
    motorSerial: initial.motorSerial ?? "",
    controllerSerial: initial.controllerSerial ?? "",
    inverterSerial: initial.inverterSerial ?? "",
    batterySerial: initial.batterySerial ?? "",
    bmsSerial: initial.bmsSerial ?? "",
    chargerSerial: initial.chargerSerial ?? "",
    batterySoH: initial.batterySoH != null ? String(initial.batterySoH) : "",
    registrationStatus: initial.registrationStatus ?? "NOT_STARTED",
    registrationNo: initial.registrationNo ?? "",
    rtoOffice: initial.rtoOffice ?? "",
    registeredAt: toDate(initial.registeredAt),
    insurer: initial.insurer ?? "",
    insurancePolicyNo: initial.insurancePolicyNo ?? "",
    insuranceValidTill: toDate(initial.insuranceValidTill),
  });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setF((s) => ({ ...s, [k]: e.target.value }));

  async function submit() {
    setBusy(true);
    try {
      await api.post(`/portal/vehicles/${vehicleId}/identity`, {
        ...f,
        batterySoH: f.batterySoH === "" ? null : Number(f.batterySoH),
      });
      toast.success("Vehicle details saved");
      router.push(backHref);
      router.refresh();
    } catch (e) {
      toast.error(
        (e as { response?: { data?: { message?: string } } })?.response?.data?.message ??
          "Could not save the details",
      );
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Identity</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-3">
          <Field label="Colour"><Input value={f.color} onChange={set("color")} placeholder="e.g. Pearl White" /></Field>
          <Field label="Chassis no."><Input value={f.chassisNo} onChange={set("chassisNo")} /></Field>
          <Field label="Key / fob no."><Input value={f.keyNo} onChange={set("keyNo")} /></Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">EV powertrain</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-3">
          <Field label="Motor serial"><Input value={f.motorSerial} onChange={set("motorSerial")} /></Field>
          <Field label="Controller serial"><Input value={f.controllerSerial} onChange={set("controllerSerial")} /></Field>
          <Field label="Inverter serial"><Input value={f.inverterSerial} onChange={set("inverterSerial")} /></Field>
          <Field label="Battery serial"><Input value={f.batterySerial} onChange={set("batterySerial")} /></Field>
          <Field label="BMS serial"><Input value={f.bmsSerial} onChange={set("bmsSerial")} /></Field>
          <Field label="Charger serial"><Input value={f.chargerSerial} onChange={set("chargerSerial")} /></Field>
          <Field label="Battery SoH (%)">
            <Input type="number" min={0} max={100} value={f.batterySoH} onChange={set("batterySoH")} />
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">
            RTO registration &amp; insurance
            {!rtoRequired && (
              <span className="ml-2 text-xs font-normal text-muted-foreground">(non-RTO model)</span>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-3">
          <Field label="Registration status">
            <Select
              value={f.registrationStatus}
              onValueChange={(v) => setF((s) => ({ ...s, registrationStatus: v }))}
            >
              <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                {Object.entries(REG_LABELS).map(([v, label]) => (
                  <SelectItem key={v} value={v}>{label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Registration no."><Input value={f.registrationNo} onChange={set("registrationNo")} placeholder="e.g. GJ01EV1234" /></Field>
          <Field label="RTO office"><Input value={f.rtoOffice} onChange={set("rtoOffice")} placeholder="e.g. Ahmedabad RTO" /></Field>
          <Field label="Registered on"><Input type="date" value={f.registeredAt} onChange={set("registeredAt")} /></Field>
          <Field label="Insurer"><Input value={f.insurer} onChange={set("insurer")} placeholder="e.g. ICICI Lombard" /></Field>
          <Field label="Policy number"><Input value={f.insurancePolicyNo} onChange={set("insurancePolicyNo")} /></Field>
          <Field label="Insurance valid till"><Input type="date" value={f.insuranceValidTill} onChange={set("insuranceValidTill")} /></Field>
        </CardContent>
      </Card>

      <div className="sticky bottom-0 -mx-1 flex items-center justify-end gap-2 border-t bg-background/95 px-1 py-3 backdrop-blur">
        <Button variant="ghost" onClick={() => router.push(backHref)} disabled={busy}>Cancel</Button>
        <Button onClick={submit} disabled={busy}>{busy ? "Saving…" : "Save details"}</Button>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs">{label}</Label>
      {children}
    </div>
  );
}
