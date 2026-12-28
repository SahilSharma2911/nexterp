"use client";

import { useMemo, useState } from "react";
import { parseAsString, useQueryState } from "nuqs";
import { Car, Wrench, Package, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Section } from "./catalogue";
import type { ItemListItem } from "@/features/items/schema";

function filterRows(rows: ItemListItem[], q: string) {
  const needle = q.trim().toLowerCase();
  if (!needle) return rows;
  return rows.filter((r) =>
    [r.itemName, r.itemCode, r.brand, r.itemGroup]
      .filter(Boolean)
      .some((v) => v!.toLowerCase().includes(needle)),
  );
}

export function PortalShop({
  vehicles,
  parts,
  accessories,
}: {
  vehicles: ItemListItem[];
  parts: ItemListItem[];
  accessories: ItemListItem[];
}) {
  const [tab, setTab] = useQueryState("tab", parseAsString.withDefault("vehicles"));
  const [q, setQ] = useState("");

  const v = useMemo(() => filterRows(vehicles, q), [vehicles, q]);
  const p = useMemo(() => filterRows(parts, q), [parts, q]);
  const a = useMemo(() => filterRows(accessories, q), [accessories, q]);

  return (
    <Tabs value={tab} onValueChange={setTab}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <TabsList>
          <TabsTrigger value="vehicles">
            <Car className="size-4" /> Vehicles
            <span className="ml-1 text-xs text-muted-foreground">{vehicles.length}</span>
          </TabsTrigger>
          <TabsTrigger value="parts">
            <Wrench className="size-4" /> Spare Parts &amp; Accessories
            <span className="ml-1 text-xs text-muted-foreground">
              {parts.length + accessories.length}
            </span>
          </TabsTrigger>
        </TabsList>
        <div className="relative w-full sm:w-64">
          <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search the catalogue…"
            className="pl-8"
          />
        </div>
      </div>

      <TabsContent value="vehicles" className="mt-5">
        <Section
          title="Vehicles"
          subtitle="Complete, ready-to-sell EVs"
          rows={v}
          Icon={Car}
        />
      </TabsContent>
      <TabsContent value="parts" className="mt-5 space-y-6">
        <Section
          title="Spare Parts"
          subtitle="Replaceable parts for service"
          rows={p}
          Icon={Wrench}
        />
        <Section
          title="Accessories"
          subtitle="Add-ons and extras"
          rows={a}
          Icon={Package}
        />
      </TabsContent>
    </Tabs>
  );
}
