"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { parseAsString, useQueryState } from "nuqs";
import { Car, Wrench, Search, Package, Store, ShoppingCart } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { VehicleThumb } from "@/components/vehicle-art";
import { ItemThumb } from "@/components/item-art";
import { fmtQty } from "@/lib/format";
import {
  VEHICLE_STATUS_LABELS,
  VEHICLE_STATUS_COLORS,
  type VehicleStatus,
} from "@/modules/dms/vehicles/schema";
import type {
  DealerStockLine,
  DealerVehicleUnit,
  ChildDealerVehicle,
} from "@/lib/services/dealer-stock";

function SearchBox({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
}) {
  return (
    <div className="relative w-full max-w-xs">
      <Search className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
      <Input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="pl-8"
      />
    </div>
  );
}

function Empty({
  icon: Icon,
  children,
}: {
  icon: React.ElementType;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed py-12 text-center">
      <Icon className="size-7 text-muted-foreground/60" />
      <p className="text-sm text-muted-foreground">{children}</p>
    </div>
  );
}

// Best-effort swatch from a colour name (falls back to grey).
function cssColor(name: string): string {
  const k = name.toLowerCase();
  if (k.includes("white")) return "#f8fafc";
  if (k.includes("black") || k.includes("midnight")) return "#1e293b";
  if (k.includes("silver")) return "#cbd5e1";
  if (k.includes("grey") || k.includes("gray") || k.includes("graphite")) return "#64748b";
  if (k.includes("red")) return "#ef4444";
  if (k.includes("blue")) return "#3b82f6";
  if (k.includes("green")) return "#22c55e";
  return "#94a3b8";
}

// Each vehicle is a unique unit (own VIN) — one card per unit, not a qty row.
// `holder` labels which dealer has it (used on the distributor's "At my dealers" tab).
function VehicleCard({ v, holder }: { v: DealerVehicleUnit; holder?: string }) {
  const color = VEHICLE_STATUS_COLORS[v.status as VehicleStatus] ?? "#64748b";
  const label = VEHICLE_STATUS_LABELS[v.status as VehicleStatus] ?? v.status;
  return (
    <Link
      href={`/portal/stock/vehicle/${v.id}`}
      className="flex flex-col overflow-hidden rounded-xl border bg-card shadow-sm transition-shadow hover:shadow-md"
    >
      <div className="flex items-center gap-3 p-3">
        <VehicleThumb imageUrl={v.imageUrl} model={v.model} color={v.color} className="size-14" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{v.model}</p>
          {v.variant && (
            <p className="truncate text-xs text-muted-foreground">{v.variant}</p>
          )}
          <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">{v.vin}</p>
          {holder && (
            <p className="mt-0.5 flex items-center gap-1 text-[11px] font-medium text-primary">
              <Store className="size-3" /> {holder}
            </p>
          )}
        </div>
      </div>
      <div className="mt-auto flex items-center justify-between gap-2 border-t bg-muted/30 px-3 py-2">
        <Badge
          variant="secondary"
          style={{ backgroundColor: `${color}22`, color }}
          className="text-[11px] font-medium"
        >
          {v.held ? label : `Incoming · ${label}`}
        </Badge>
        <span className="flex items-center gap-2 text-[11px] text-muted-foreground">
          {v.color && (
            <span className="flex items-center gap-1">
              <span
                className="size-2.5 rounded-full border"
                style={{ backgroundColor: cssColor(v.color) }}
              />
              {v.color}
            </span>
          )}
          {v.batterySoH != null && <span>SoH {v.batterySoH}%</span>}
        </span>
      </div>
    </Link>
  );
}

// Parts & accessories keep a quantity (interchangeable units) — one card per item.
// Clicking the body opens the item; a dedicated action sells it to a customer.
function PartCard({ p }: { p: DealerStockLine }) {
  const inStock = p.qty > 0;
  return (
    <div className="flex flex-col overflow-hidden rounded-xl border bg-card shadow-sm transition-shadow hover:shadow-md">
      <Link href={`/portal/stock/${p.itemId}`} className="flex items-center gap-3 p-3">
        <ItemThumb name={p.itemName} group={p.itemGroup} className="size-12" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{p.itemName}</p>
          <p className="font-mono text-[11px] text-muted-foreground">{p.itemCode}</p>
        </div>
        <div className="text-right">
          <p className="text-lg font-bold leading-none tabular-nums">{fmtQty(p.qty)}</p>
          <p className="text-[11px] text-muted-foreground">{p.uom}</p>
        </div>
      </Link>
      <div className="mt-auto border-t bg-muted/30 p-2">
        {inStock ? (
          <Button asChild size="sm" variant="outline" className="w-full">
            <Link href={`/portal/stock/${p.itemId}/sell`}>
              <ShoppingCart className="size-4" /> Sell to customer
            </Link>
          </Button>
        ) : (
          <Button size="sm" variant="outline" className="w-full" disabled>
            <ShoppingCart className="size-4" /> Out of stock
          </Button>
        )}
      </div>
    </div>
  );
}

export function PortalStockTabs({
  vehicles,
  parts,
  atDealers = [],
}: {
  vehicles: DealerVehicleUnit[];
  parts: DealerStockLine[];
  atDealers?: ChildDealerVehicle[];
}) {
  const [tab, setTab] = useQueryState("tab", parseAsString.withDefault("vehicles"));
  const [vq, setVq] = useState("");
  const [pq, setPq] = useState("");
  const [dq, setDq] = useState("");

  const filteredVehicles = useMemo(() => {
    const q = vq.trim().toLowerCase();
    if (!q) return vehicles;
    return vehicles.filter((v) =>
      [v.vin, v.model, v.variant, v.color].some((x) => x?.toLowerCase().includes(q)),
    );
  }, [vehicles, vq]);

  const filteredParts = useMemo(() => {
    const q = pq.trim().toLowerCase();
    if (!q) return parts;
    return parts.filter((p) =>
      [p.itemName, p.itemCode].some((x) => x?.toLowerCase().includes(q)),
    );
  }, [parts, pq]);

  const filteredAtDealers = useMemo(() => {
    const q = dq.trim().toLowerCase();
    if (!q) return atDealers;
    return atDealers.filter((v) =>
      [v.vin, v.model, v.variant, v.dealerName].some((x) => x?.toLowerCase().includes(q)),
    );
  }, [atDealers, dq]);

  const showAtDealers = atDealers.length > 0;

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
        {showAtDealers && (
          <TabsTrigger value="atdealers">
            <Store className="size-4" /> At my dealers
            <span className="ml-1 text-xs text-muted-foreground">{atDealers.length}</span>
          </TabsTrigger>
        )}
      </TabsList>

      <TabsContent value="vehicles" className="mt-4 space-y-3">
        {vehicles.length > 0 && (
          <SearchBox value={vq} onChange={setVq} placeholder="Search VIN, model, colour…" />
        )}
        {filteredVehicles.length === 0 ? (
          <Empty icon={Car}>
            {vehicles.length === 0
              ? "No vehicles yet. Raise a request to get stock allocated."
              : "No vehicles match your search."}
          </Empty>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {filteredVehicles.map((v) => (
              <VehicleCard key={v.id} v={v} />
            ))}
          </div>
        )}
      </TabsContent>

      <TabsContent value="parts" className="mt-4 space-y-3">
        {parts.length > 0 && (
          <SearchBox value={pq} onChange={setPq} placeholder="Search parts & accessories…" />
        )}
        {filteredParts.length === 0 ? (
          <Empty icon={Package}>
            {parts.length === 0
              ? "No parts or accessories in your warehouse yet."
              : "No parts match your search."}
          </Empty>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {filteredParts.map((p) => (
              <PartCard key={p.itemId} p={p} />
            ))}
          </div>
        )}
      </TabsContent>

      {/* Distributor only — vehicles it allocated on to its dealers, still
          trackable (status + full lifecycle) after leaving its own stock. */}
      {showAtDealers && (
        <TabsContent value="atdealers" className="mt-4 space-y-3">
          <p className="text-sm text-muted-foreground">
            Vehicles you&apos;ve sent on to your dealers — click any to see its
            status and full journey.
          </p>
          <SearchBox value={dq} onChange={setDq} placeholder="Search VIN, model, dealer…" />
          {filteredAtDealers.length === 0 ? (
            <Empty icon={Store}>No vehicles match your search.</Empty>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {filteredAtDealers.map((v) => (
                <VehicleCard key={v.id} v={v} holder={v.dealerName} />
              ))}
            </div>
          )}
        </TabsContent>
      )}
    </Tabs>
  );
}
