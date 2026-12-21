"use client";

import Link from "next/link";
import { Hash, PackagePlus, Plus, Printer, ScanLine } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useCanWrite } from "@/components/session-context";
import { SerialStatusBadge } from "./columns";
import { useSerialsForItem } from "./queries";

// Units for a single item, shown on the Item detail page. Two modes:
//  • serial-tracked items (Item.hasSerialNo) — each unit carries a real serial
//    the user controls, and can be registered manually ("New serial").
//  • plain stock items — every unit still gets a unique auto-barcode, but units
//    only come in on a receipt, so there's nothing to register by hand here
//    (the action takes you to Add stock instead).
export function ItemSerials({
  itemId,
  serialTracked = true,
  basePath = "/stock/items",
}: {
  itemId: string;
  serialTracked?: boolean;
  basePath?: string;
}) {
  const { data, isLoading } = useSerialsForItem(itemId);
  const canWrite = useCanWrite("stock");

  const Icon = serialTracked ? Hash : ScanLine;
  const title = serialTracked ? "Serial numbers" : "Units & barcodes";

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <CardTitle className="flex items-center gap-2 text-sm">
          <Icon className="size-4 text-muted-foreground" />
          {title} {data ? `(${data.length})` : ""}
        </CardTitle>
        <div className="flex items-center gap-2">
          {data && data.length > 0 && (
            <Button asChild variant="outline" size="sm">
              <Link href={`${basePath}/${itemId}/labels`}>
                <Printer className="size-4" />
                Print labels
              </Link>
            </Button>
          )}
          {canWrite &&
            (serialTracked ? (
              <Button asChild variant="outline" size="sm">
                <Link href={`${basePath}/${itemId}/units/new`}>
                  <Plus className="size-4" />
                  New serial
                </Link>
              </Button>
            ) : (
              <Button asChild variant="outline" size="sm">
                <Link href={`/stock/stock-entry/new?itemId=${itemId}`}>
                  <PackagePlus className="size-4" />
                  Add stock
                </Link>
              </Button>
            ))}
        </div>
      </CardHeader>
      <CardContent className="p-0">
        {isLoading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-9 w-full" />
            ))}
          </div>
        ) : !data || data.length === 0 ? (
          <p className="px-6 pb-5 text-sm text-muted-foreground">
            {serialTracked
              ? "No serial numbers recorded for this item yet."
              : "No units in stock yet — they're created automatically when stock is received."}
          </p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-y text-left text-xs text-muted-foreground">
                <th className="p-3 font-medium">
                  {serialTracked ? "Serial" : "Unit"}
                </th>
                <th className="p-3 font-medium">Barcode</th>
                <th className="p-3 font-medium">Warehouse</th>
                <th className="p-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {data.map((s) => (
                <tr key={s.id} className="border-b last:border-0">
                  <td className="p-3">
                    <Link
                      href={`${basePath}/${itemId}/units/${s.id}`}
                      className="font-mono text-xs text-primary hover:underline"
                    >
                      {s.serialNo}
                    </Link>
                  </td>
                  <td className="p-3 font-mono text-xs text-muted-foreground">
                    {s.barcode ?? "—"}
                  </td>
                  <td className="p-3 text-muted-foreground">
                    {s.warehouseName ?? "—"}
                  </td>
                  <td className="p-3">
                    <SerialStatusBadge status={s.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </CardContent>
    </Card>
  );
}
