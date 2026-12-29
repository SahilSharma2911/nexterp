"use client";

import { ClipboardCheck } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useCanWrite } from "@/components/session-context";
import { PdiDetail } from "./pdi-detail";
import { usePdis, useCreatePdi } from "./queries";

// The PDI tab on the vehicle detail: embeds the rich PDI workspace for this
// vehicle's latest inspection, or offers to start one.
//
// `dealerHeld` → the unit is at a dealer, so PDI is the dealer's job (done in
// their portal). Staff can view a submitted PDI but can't open a fresh one.
export function VehiclePdiTab({
  vehicleId,
  dealerHeld,
}: {
  vehicleId: string;
  dealerHeld?: boolean;
}) {
  const canWrite = useCanWrite("dms") && !dealerHeld;
  const { data, isLoading } = usePdis({
    page: 1,
    limit: 10,
    q: "",
    sort: "",
    status: "",
    vehicle: vehicleId,
  });
  const create = useCreatePdi();

  if (isLoading) return <Skeleton className="h-96 w-full rounded-xl" />;

  // Show the latest active inspection; a cancelled one lets you start fresh.
  const pdi = data?.rows?.find((r) => r.status !== "CANCELLED");
  if (pdi) return <PdiDetail pdiId={pdi.id} readOnly={dealerHeld} />;

  return (
    <Card>
      <CardContent className="flex flex-col items-start gap-3 py-6">
        <p className="text-sm text-muted-foreground">
          {dealerHeld
            ? "The Pre-Delivery Inspection is performed by the dealer in their portal. It will appear here once they submit it."
            : "No Pre-Delivery Inspection has been opened for this vehicle yet."}
        </p>
        {canWrite && (
          <Button
            disabled={create.isPending}
            onClick={() => create.mutate({ vehicleId })}
          >
            <ClipboardCheck className="size-4" />
            Start PDI
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
