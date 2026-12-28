"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ClipboardCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Combobox } from "@/components/ui/combobox";
import { useVehicleOptions } from "@/modules/dms/vehicles/queries";

// Pick a vehicle → the page renders that vehicle's full eligibility report.
// Eligibility is per-vehicle; the report auto-reads coverage, mileage, battery
// SoH and service history — no fault code / odometer to type in by hand.
export function EligibilityVehiclePicker() {
  const router = useRouter();
  // "covered" → only vehicles that actually carry an active warranty, since
  // that's what an eligibility check is for.
  const { data: vehicles = [] } = useVehicleOptions("covered");
  const [vehicleId, setVehicleId] = useState("");

  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-sm">
          <ClipboardCheck className="size-4 text-primary" />
          Select a vehicle to check
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row">
          <Combobox
            className="w-full sm:flex-1"
            options={vehicles.map((v) => ({
              value: v.id,
              label: `${v.vin} · ${v.model}`,
            }))}
            value={vehicleId}
            onChange={setVehicleId}
            placeholder="Pick a vehicle…"
            searchPlaceholder="Search VIN / model…"
          />
          <Button
            className="sm:w-auto"
            disabled={!vehicleId}
            onClick={() =>
              router.push(`/dms/warranties/eligibility?vehicle=${vehicleId}`)
            }
          >
            Run eligibility check
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          Only sold vehicles under active warranty are listed. We check the whole
          vehicle automatically — coverage status, mileage, battery health and
          service history. No codes to enter.
        </p>
        {vehicles.length === 0 && (
          <p className="rounded-md border border-dashed px-3 py-2 text-xs text-muted-foreground">
            No vehicles under active warranty yet — deliver a vehicle (which
            registers its warranty) to run an eligibility check.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
