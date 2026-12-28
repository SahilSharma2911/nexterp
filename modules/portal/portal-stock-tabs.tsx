"use client";

import { parseAsString, useQueryState } from "nuqs";
import { Car, Wrench } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ClientDataTable } from "@/components/data-table/client-data-table";
import { portalStockColumns } from "./portal-stock-columns";
import type { DealerStockLine } from "@/lib/services/dealer-stock";

export function PortalStockTabs({ lines }: { lines: DealerStockLine[] }) {
  const [tab, setTab] = useQueryState("tab", parseAsString.withDefault("vehicles"));
  const vehicles = lines.filter((l) => l.isVehicle);
  const parts = lines.filter((l) => !l.isVehicle);

  return (
    <Tabs value={tab} onValueChange={setTab}>
      <TabsList>
        <TabsTrigger value="vehicles">
          <Car className="size-4" /> Vehicles
          <span className="ml-1 text-xs text-muted-foreground">{vehicles.length}</span>
        </TabsTrigger>
        <TabsTrigger value="parts">
          <Wrench className="size-4" /> Spare Parts &amp; Accessories
          <span className="ml-1 text-xs text-muted-foreground">{parts.length}</span>
        </TabsTrigger>
      </TabsList>
      <TabsContent value="vehicles" className="mt-4">
        <ClientDataTable
          columns={portalStockColumns}
          data={vehicles}
          searchPlaceholder="Search your vehicles…"
          emptyMessage="No vehicles in your warehouse yet. Raise a request to get stock allocated."
        />
      </TabsContent>
      <TabsContent value="parts" className="mt-4">
        <ClientDataTable
          columns={portalStockColumns}
          data={parts}
          searchPlaceholder="Search parts & accessories…"
          emptyMessage="No parts or accessories in your warehouse yet."
        />
      </TabsContent>
    </Tabs>
  );
}
