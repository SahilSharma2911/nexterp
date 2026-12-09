"use client";

import {
  IndianRupee,
  FileText,
  Package,
  Truck,
  CheckCircle2,
  AlertTriangle,
  TrendingUp,
} from "lucide-react";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
import { fmtMoney, fmtQty } from "@/lib/format";
import type { DeliveryOverview as DeliveryOverviewData } from "@/lib/services/delivery-note";

// "Dispatch & Delivery Control" — the KPI row on the Delivery Notes page, the
// selling-side mirror of the Goods Receiving overview. Built on StatCards.
// `compact` keeps the four headline numbers for the list page.
export function DeliveryOverview({
  data,
  compact = false,
}: {
  data: DeliveryOverviewData;
  compact?: boolean;
}) {
  const items: StatItem[] = [
    {
      label: "Dispatched Value",
      value: fmtMoney(data.dispatchedValue),
      sub: `${data.noteCount} posted${
        data.draftCount > 0 ? ` · ${data.draftCount} draft` : ""
      }`,
      icon: IndianRupee,
      color: "blue",
      href: "/selling/delivery-note?status=SUBMITTED",
    },
    {
      label: "Delivery Notes",
      value: data.noteCount,
      sub: "Posted shipments",
      icon: FileText,
      color: "violet",
      href: "/selling/delivery-note?status=SUBMITTED",
    },
    {
      label: "Units Shipped",
      value: fmtQty(data.unitsShipped),
      sub: "Total quantity dispatched",
      icon: Package,
      color: "teal",
      href: "/selling/delivery-note?status=SUBMITTED",
    },
    {
      label: "In Transit",
      value: data.inTransit,
      sub: "Dispatched, not yet delivered",
      icon: Truck,
      tone: data.inTransit > 0 ? "warning" : "default",
      href: "/selling/delivery-note?deliveryStatus=IN_TRANSIT",
    },
    {
      label: "Delivered",
      value: data.delivered,
      sub: "Receipt confirmed",
      icon: CheckCircle2,
      tone: "positive",
      href: "/selling/delivery-note?deliveryStatus=DELIVERED",
    },
    {
      label: "Exceptions",
      value: data.exceptions,
      sub: "Flagged on delivery",
      icon: AlertTriangle,
      tone: data.exceptions > 0 ? "negative" : "default",
      href: "/selling/delivery-note?deliveryStatus=EXCEPTION",
    },
    {
      label: "Gross Margin",
      value: fmtMoney(data.margin),
      sub: "Selling value − COGS",
      icon: TrendingUp,
      tone: data.margin >= 0 ? "positive" : "negative",
      href: "/selling/delivery-note",
    },
  ];

  // Headline four for the list page: value dispatched, volume, in-flight, done.
  const shown = compact ? [items[0], items[2], items[3], items[4]] : items;

  return (
    <section className="mb-6 space-y-3">
      <h2 className="text-sm font-semibold text-muted-foreground">
        Dispatch &amp; Delivery Control
      </h2>
      <StatCards items={shown} />
    </section>
  );
}
