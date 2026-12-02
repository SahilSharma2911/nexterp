"use client";

import Link from "next/link";
import { GitBranch } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { fmtDateTime } from "@/lib/format";
import { useVehicleGenealogy } from "./queries";

// Read-only component genealogy for a vehicle: the serial units installed into
// its VIN, captured at work-order completion.
export function VehicleGenealogy({ vehicleId }: { vehicleId: string }) {
  const { data: rows = [] } = useVehicleGenealogy(vehicleId);
  if (rows.length === 0) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-sm">
          <GitBranch className="size-4 text-muted-foreground" />
          Component genealogy ({rows.length})
        </CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        <ul className="divide-y text-sm">
          {rows.map((c) => (
            <li
              key={c.id}
              className="flex items-center justify-between gap-2 px-4 py-2.5"
            >
              <span className="min-w-0">
                <Link
                  href={`/stock/items/${c.componentItemId}`}
                  className="font-mono text-xs text-primary hover:underline"
                >
                  {c.componentItemCode}
                </Link>{" "}
                <span className="text-muted-foreground">
                  {c.componentItemName}
                </span>
              </span>
              <span className="flex items-center gap-2">
                <span className="font-mono text-xs">{c.componentSerial}</span>
                <span className="text-xs text-muted-foreground">
                  {fmtDateTime(c.installedAt)}
                </span>
              </span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
