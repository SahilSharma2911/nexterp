"use client";

import Link from "next/link";
import { Archive, MapPin, Warehouse } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useCanWrite } from "@/components/session-context";
import type { Item } from "./schema";

function Place({
  icon: Icon,
  label,
  value,
  href,
}: {
  icon: React.ElementType;
  label: string;
  value: string | null;
  href?: string;
}) {
  return (
    <div className="flex items-start gap-3 rounded-lg border p-4">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted">
        <Icon className="size-4 text-muted-foreground" />
      </span>
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground">{label}</p>
        {value && href ? (
          <Link href={href} className="text-sm font-medium text-primary hover:underline">
            {value}
          </Link>
        ) : (
          <p className="text-sm font-medium">{value ?? "Not assigned"}</p>
        )}
      </div>
    </div>
  );
}

// Where this item physically lives: its default warehouse and rack / bin.
// Rack & bin management sits under the item so staff set it right here.
export function ItemStorage({ item }: { item: Item }) {
  const canWrite = useCanWrite("stock");
  return (
    <Card className="gap-3">
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="text-sm">Storage location</CardTitle>
        {canWrite && (
          <Button asChild variant="outline" size="sm">
            <Link href={`/stock/items/${item.id}/edit`}>Change location</Link>
          </Button>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Place
            icon={Warehouse}
            label="Default warehouse (receipts & issues)"
            value={item.defaultWarehouseName}
            href={
              item.defaultWarehouseId
                ? `/stock/warehouses/${item.defaultWarehouseId}`
                : undefined
            }
          />
          <Place
            icon={MapPin}
            label="Rack · bin"
            value={item.storageLocation}
            href={item.storageBinId ? `/stock/bins/${item.storageBinId}` : undefined}
          />
        </div>
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <Archive className="size-3.5" />
          Racks and bins are set up per warehouse under{" "}
          <Link href="/stock/warehouses" className="text-primary hover:underline">
            Warehouses
          </Link>
          ; the quantity held in each warehouse is on the Inventory tab.
        </p>
      </CardContent>
    </Card>
  );
}
