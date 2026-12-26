"use client";

import {
  ArrowDownToLine,
  Boxes,
  Building2,
  CheckCircle2,
  Factory,
  Lock,
  ShoppingCart,
  Store,
  Trash2,
  Truck,
  User,
  Wrench,
} from "lucide-react";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { fmtMoney } from "@/lib/format";
import { reservationPurposeLabel } from "@/features/reservations/schema";
import { useItemInventory } from "./queries";

const qty = (n: number) => n.toLocaleString("en-IN", { maximumFractionDigits: 3 });

function FlowRow({
  icon: Icon,
  label,
  hint,
  value,
  tone,
}: {
  icon: React.ElementType;
  label: string;
  hint: string;
  value: number;
  tone: "in" | "out" | "neutral";
}) {
  return (
    <div className="flex items-center gap-3 rounded-lg border p-3">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted">
        <Icon className="size-4 text-muted-foreground" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{label}</p>
        <p className="truncate text-xs text-muted-foreground">{hint}</p>
      </div>
      <span
        className={
          "text-base font-bold tabular-nums " +
          (tone === "in" && value
            ? "text-emerald-600"
            : tone === "out" && value
              ? "text-rose-600"
              : "")
        }
      >
        {tone === "in" && value ? "+" : tone === "out" && value ? "−" : ""}
        {qty(Math.abs(value))}
      </span>
    </div>
  );
}

// Every quantity of the item, derived from posted transactions — the item
// master never stores a typed-in quantity (client requirement).
export function ItemInventoryPanel({ itemId, uom }: { itemId: string; uom: string }) {
  const { data: s, isLoading } = useItemInventory(itemId);

  const cards: StatItem[] | undefined = s && [
    {
      label: "In stock",
      value: qty(s.atCentral),
      icon: Boxes,
      sub:
        s.atDealers > 0
          ? `${uom} in company stock · ${qty(s.atDealers)} out at dealers`
          : `${uom} in company stock · ${fmtMoney(s.stockValue)}`,
      href: "/stock/balance",
    },
    {
      label: "Available",
      value: qty(s.available),
      icon: CheckCircle2,
      tone: s.available > 0 ? "positive" : "negative",
      sub: "free to sell / allocate",
      href: "/stock/balance",
    },
    {
      label: "Allocated",
      value: qty(s.reserved),
      icon: Lock,
      sub: s.held ? `+ ${qty(s.held)} on hold` : "committed to orders / production",
      href: "/stock/balance",
    },
    {
      label: "Pending purchase",
      value: qty(s.pendingPurchase),
      icon: ShoppingCart,
      sub: `projected ${qty(s.projected)} once received`,
      href: "/buying/purchase-order",
    },
  ];

  if (isLoading || !s) {
    return (
      <div className="space-y-3">
        <StatCards items={undefined} loading />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  const f = s.flows;
  return (
    <div className="space-y-4">
      <StatCards items={cards} />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="gap-3">
          <CardHeader>
            <CardTitle className="text-sm">Stock in — where it came from</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-2">
            <FlowRow
              icon={ShoppingCart}
              label="Ordered from suppliers"
              hint="on submitted purchase orders"
              value={s.totalOrdered}
              tone="neutral"
            />
            <FlowRow
              icon={ArrowDownToLine}
              label="Received against purchase orders"
              hint={
                f.purchaseReturned
                  ? `purchase receipts · ${qty(f.purchaseReturned)} returned to supplier`
                  : "purchase receipts"
              }
              value={f.purchaseReceived}
              tone="in"
            />
            <FlowRow
              icon={Boxes}
              label="Opening stock"
              hint="existed before go-live"
              value={f.openingStock}
              tone="in"
            />
            <FlowRow
              icon={ArrowDownToLine}
              label="Direct purchases / other receipts"
              hint="stock entry receipts without a PO"
              value={f.directReceived}
              tone="in"
            />
            {f.produced > 0 && (
              <FlowRow
                icon={Factory}
                label="Produced in manufacturing"
                hint="finished goods from work orders"
                value={f.produced}
                tone="in"
              />
            )}
            {f.customerReturns > 0 && (
              <FlowRow
                icon={User}
                label="Customer returns"
                hint="returned on delivery notes"
                value={f.customerReturns}
                tone="in"
              />
            )}
          </CardContent>
        </Card>

        <Card className="gap-3">
          <CardHeader>
            <CardTitle className="text-sm">Stock out — where it went</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-2">
            <FlowRow
              icon={Store}
              label="Sold to dealers / distributors"
              hint="delivery notes to dealer channel"
              value={f.soldToDealers}
              tone="out"
            />
            <FlowRow
              icon={User}
              label="Sold to independent customers"
              hint="delivery notes to direct customers"
              value={f.soldToCustomers}
              tone="out"
            />
            <FlowRow
              icon={Factory}
              label="Consumed in manufacturing"
              hint="issued to work orders, net of returns"
              value={f.consumedInManufacturing}
              tone="out"
            />
            {f.usedInService > 0 && (
              <FlowRow
                icon={Wrench}
                label="Used in service"
                hint="job cards"
                value={f.usedInService}
                tone="out"
              />
            )}
            {f.otherOut > 0 && (
              <FlowRow
                icon={Truck}
                label="Other issues"
                hint="stock entry — material issue"
                value={f.otherOut}
                tone="out"
              />
            )}
            {f.writtenOff > 0 && (
              <FlowRow
                icon={Trash2}
                label="Written off"
                hint="scrapped / damaged — removed from inventory"
                value={f.writtenOff}
                tone="out"
              />
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="gap-3">
          <CardHeader>
            <CardTitle className="text-sm">Where the stock is now</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-2">
            <FlowRow
              icon={Building2}
              label="Company warehouses"
              hint="central / factory / regional"
              value={s.atCentral}
              tone="neutral"
            />
            <FlowRow
              icon={Store}
              label="Dealer warehouses"
              hint={`net ${qty(f.sentToDealerWarehouses)} transferred to dealers`}
              value={s.atDealers}
              tone="neutral"
            />
            {f.adjustments !== 0 && (
              <FlowRow
                icon={Boxes}
                label="Stock adjustments"
                hint="reconciliation / repack (net)"
                value={f.adjustments}
                tone={f.adjustments > 0 ? "in" : "out"}
              />
            )}
          </CardContent>
        </Card>

        <Card className="gap-3">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-sm">Allocated for</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-2">
            {s.reservedFor.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                Nothing reserved — all stock is free to allocate.
              </p>
            ) : (
              s.reservedFor.map((r) => (
                <FlowRow
                  key={r.purpose}
                  icon={Lock}
                  label={reservationPurposeLabel(r.purpose)}
                  hint="active reservations"
                  value={r.qty}
                  tone="neutral"
                />
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
