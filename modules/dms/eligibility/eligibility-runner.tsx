"use client";

import { useState } from "react";
import { CheckCircle2, XCircle, AlertTriangle, MinusCircle } from "lucide-react";
import { api } from "@/lib/axios";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Combobox } from "@/components/ui/combobox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useVehicleOptions } from "@/modules/dms/vehicles/queries";
import {
  COMPONENT_LABELS,
  RESULT_LABELS,
  WARRANTY_COMPONENTS,
  type EligibilityRunResult,
} from "./schema";

const STATUS_ICON = {
  pass: <CheckCircle2 className="size-4 text-emerald-600" />,
  fail: <XCircle className="size-4 text-rose-600" />,
  warn: <AlertTriangle className="size-4 text-amber-600" />,
  na: <MinusCircle className="size-4 text-muted-foreground" />,
};

const RESULT_STYLE: Record<string, string> = {
  ELIGIBLE: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  ELIGIBLE_REVIEW: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400",
  CONDITIONAL: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400",
  NOT_ELIGIBLE: "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-400",
  INSUFFICIENT: "text-muted-foreground",
};

export function EligibilityRunner() {
  const { data: vehicles = [] } = useVehicleOptions();
  const [vehicleId, setVehicleId] = useState("");
  const [component, setComponent] = useState<(typeof WARRANTY_COMPONENTS)[number]>("BATTERY");
  const [faultCode, setFaultCode] = useState("");
  const [odometer, setOdometer] = useState("");
  const [soH, setSoH] = useState("");
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState<EligibilityRunResult | null>(null);

  async function run() {
    if (!vehicleId) {
      toast.error("Pick a vehicle");
      return;
    }
    setBusy(true);
    try {
      const { data } = await api.post<EligibilityRunResult>("/eligibility-checks", {
        vehicleId,
        component,
        faultCode: faultCode || null,
        odometerKm: odometer === "" ? null : Number(odometer),
        batterySoH: soH === "" ? null : Number(soH),
      });
      setReport(data);
      toast.success(`${data.name} · ${RESULT_LABELS[data.result]}`);
    } catch (e) {
      toast.error(
        (e as { response?: { data?: { message?: string } } })?.response?.data
          ?.message ?? "Check failed",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Run eligibility check</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <Combobox
            options={vehicles.map((v) => ({ value: v.id, label: `${v.vin} · ${v.model}` }))}
            value={vehicleId}
            onChange={setVehicleId}
            placeholder="Pick a vehicle…"
            searchPlaceholder="Search VIN / model…"
          />
          <Select value={component} onValueChange={(v) => setComponent(v as typeof component)}>
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {WARRANTY_COMPONENTS.map((c) => (
                <SelectItem key={c} value={c}>
                  {COMPONENT_LABELS[c]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Input value={faultCode} onChange={(e) => setFaultCode(e.target.value)} placeholder="Fault code (e.g. P0A46)" />
          <div className="flex gap-2">
            <Input type="number" min="0" value={odometer} onChange={(e) => setOdometer(e.target.value)} placeholder="Odometer km" />
            <Input type="number" min="0" max="100" value={soH} onChange={(e) => setSoH(e.target.value)} placeholder="Battery SoH %" />
          </div>
          <Button disabled={busy} onClick={run}>
            {busy ? "Checking…" : "Run check"}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
          <CardTitle className="text-sm">Result</CardTitle>
          {report && (
            <Badge variant="outline" className={RESULT_STYLE[report.result]}>
              {RESULT_LABELS[report.result]}
            </Badge>
          )}
        </CardHeader>
        <CardContent>
          {!report ? (
            <p className="text-sm text-muted-foreground">
              Run a check to see the eligibility breakdown.
            </p>
          ) : (
            <div className="space-y-3">
              <p className="text-sm">
                <span className="font-mono text-xs text-muted-foreground">{report.name}</span>{" "}
                · {report.vin} · {report.model}
              </p>
              <p className="text-sm">{report.note}</p>
              <ul className="divide-y text-sm">
                {report.checks.map((c) => (
                  <li key={c.key} className="flex items-start gap-2 py-2">
                    <span className="mt-0.5 shrink-0">{STATUS_ICON[c.status]}</span>
                    <span>
                      <span className="font-medium">{c.label}</span>
                      <span className="block text-xs text-muted-foreground">{c.detail}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
