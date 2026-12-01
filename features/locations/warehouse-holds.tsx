"use client";

import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { BookmarkCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useCanWrite } from "@/components/session-context";
import { fmtQty } from "@/lib/format";
import { useReleaseReservation } from "@/features/reservations/queries";
import { useWarehouseReservations, locationKeys } from "./queries";

// Active explicit holds in a warehouse, shown on the warehouse detail.
export function WarehouseHolds({ warehouseId }: { warehouseId: string }) {
  const canWrite = useCanWrite("stock");
  const qc = useQueryClient();
  const { data: holds = [] } = useWarehouseReservations(warehouseId);
  const release = useReleaseReservation();

  if (holds.length === 0) return null;

  function releaseHold(id: string) {
    release.mutate(id, {
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: locationKeys.holds(warehouseId) });
        qc.invalidateQueries({ queryKey: ["reservations"] });
        qc.invalidateQueries({ queryKey: ["items"] });
      },
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-sm">
          <BookmarkCheck className="size-4 text-muted-foreground" />
          Active holds ({holds.length})
        </CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        <ul className="divide-y">
          {holds.map((h) => (
            <li
              key={h.id}
              className="flex items-center gap-2 px-4 py-2.5 text-sm"
            >
              <span className="font-medium tabular-nums">{fmtQty(h.qty)}</span>
              <Link
                href={`/stock/items/${h.itemId}`}
                className="min-w-0 truncate"
              >
                <span className="font-mono text-xs text-primary hover:underline">
                  {h.itemCode}
                </span>
                <span className="ml-2 text-muted-foreground">{h.itemName}</span>
              </Link>
              <span className="rounded bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">
                {h.referenceType ?? "Manual"}
                {h.referenceNo ? ` · ${h.referenceNo}` : ""}
              </span>
              {canWrite && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="ml-auto h-7 text-xs"
                  disabled={release.isPending}
                  onClick={() => releaseHold(h.id)}
                >
                  Release
                </Button>
              )}
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
