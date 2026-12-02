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
export function VehiclePdiTab({ vehicleId }: { vehicleId: string }) {
  const canWrite = useCanWrite("dms");
  const { data, isLoading } = usePdis({
    page: 1,
    limit: 1,
    q: "",
    sort: "",
    status: "",
    vehicle: vehicleId,
  });
  const create = useCreatePdi();

  if (isLoading) return <Skeleton className="h-96 w-full rounded-xl" />;

  const pdi = data?.rows?.[0];
  if (pdi) return <PdiDetail pdiId={pdi.id} embedded />;

  return (
    <Card>
      <CardContent className="flex flex-col items-start gap-3 py-6">
        <p className="text-sm text-muted-foreground">
          No Pre-Delivery Inspection has been opened for this vehicle yet.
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
