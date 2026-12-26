"use client";

import Link from "next/link";
import { Plus, Car } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useVehicles } from "@/modules/dms/vehicles/queries";
import {
  VEHICLE_STATUS_LABELS,
  type VehicleStatus,
} from "@/modules/dms/vehicles/schema";

// The VIN units of a model item — a serial-style register, with a shortcut to
// add another unit pre-linked to this model.
export function ItemVehicleUnits({
  itemId,
  // Accepted for parity with the other item sub-panels; this panel only links
  // into /dms/vehicles, so there are no item-scoped sub-routes to re-base.
  basePath: _basePath = "/stock/items",
}: {
  itemId: string;
  basePath?: string;
}) {
  void _basePath;
  const { data, isLoading } = useVehicles({
    itemId,
    status: "all",
    page: 1,
    limit: 100,
    q: "",
    sort: "createdAt:desc",
  });
  const rows = data?.rows ?? [];

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
        <CardTitle className="flex items-center gap-2 text-sm">
          <Car className="size-4" /> Vehicle units
          {data && (
            <span className="text-xs font-normal text-muted-foreground">
              ({data.total})
            </span>
          )}
        </CardTitle>
        <Button asChild size="sm">
          <Link href={`/dms/vehicles/new?itemId=${itemId}`}>
            <Plus className="size-4" /> Add unit
          </Link>
        </Button>
      </CardHeader>
      <CardContent className="p-0">
        {isLoading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-9 w-full" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <p className="p-4 text-sm text-muted-foreground">
            No units of this model yet. Use “Add unit” to register a VIN.
          </p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-y text-left text-xs text-muted-foreground">
                <th className="p-3 font-medium">VIN</th>
                <th className="p-3 font-medium">Variant / Colour</th>
                <th className="p-3 font-medium">Status</th>
                <th className="p-3 font-medium">Dealer</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((v) => (
                <tr key={v.id} className="border-b last:border-0 hover:bg-muted/40">
                  <td className="p-3">
                    <Link
                      href={`/dms/vehicles/${v.id}`}
                      className="font-mono text-xs font-medium text-primary hover:underline"
                    >
                      {v.vin}
                    </Link>
                  </td>
                  <td className="p-3 text-muted-foreground">
                    {[v.variant, v.color].filter(Boolean).join(" · ") || "—"}
                  </td>
                  <td className="p-3">
                    <Badge variant="outline" className="text-[11px]">
                      {VEHICLE_STATUS_LABELS[v.status as VehicleStatus] ??
                        v.status}
                    </Badge>
                  </td>
                  <td className="p-3 text-muted-foreground">{v.dealer ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </CardContent>
    </Card>
  );
}
