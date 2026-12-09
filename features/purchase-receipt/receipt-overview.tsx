"use client";

import {
  IndianRupee,
  PackageCheck,
  XCircle,
  ShieldAlert,
  PackageX,
  Percent,
  ScanBarcode,
} from "lucide-react";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
import { fmtMoney, fmtQty } from "@/lib/format";
import type { ReceiptOverview as ReceiptOverviewData } from "@/lib/services/purchase-receipt";

// "Goods Receiving & Inventory Control Centre" — the KPI row on the Purchase
// Receipt page. Answers: what physically arrived, how much was accepted (and so
// available for production), how much was rejected / held for inspection, and
// how well the received material is traceable by batch / serial. Built on the
// shared StatCards tile so it matches the dashboard look.
export function ReceiptOverview({
  data,
  compact = false,
}: {
  data: ReceiptOverviewData;
  compact?: boolean;
}) {
  const items: StatItem[] = [
    {
      label: "Received Value",
      value: fmtMoney(data.receivedValue),
      sub: `${data.receiptCount} posted${
        data.draftCount > 0 ? ` · ${data.draftCount} draft` : ""
      }`,
      icon: IndianRupee,
      color: "blue",
      href: "/buying/purchase-receipt?status=SUBMITTED",
    },
    {
      label: "Accepted (available)",
      value: fmtQty(data.acceptedQty),
      sub: "Stocked for production",
      icon: PackageCheck,
      tone: "positive",
      href: "/buying/purchase-receipt?status=SUBMITTED",
    },
    {
      label: "Rejected",
      value: fmtQty(data.rejectedQty),
      sub: "Failed QC — not stocked",
      icon: XCircle,
      tone: data.rejectedQty > 0 ? "negative" : "default",
      href: "/buying/purchase-receipt?status=SUBMITTED",
    },
    {
      label: "Awaiting Inspection",
      value: fmtQty(data.quarantineQty),
      sub: "Held in quarantine",
      icon: ShieldAlert,
      tone: data.quarantineQty > 0 ? "warning" : "default",
      href: "/buying/purchase-receipt?status=SUBMITTED",
    },
    {
      label: "Damaged",
      value: fmtQty(data.damagedQty),
      sub: "Reported on arrival",
      icon: PackageX,
      tone: data.damagedQty > 0 ? "warning" : "default",
      href: "/buying/purchase-receipt?status=SUBMITTED",
    },
    {
      label: "Rejection Rate",
      value: data.rejectionRate == null ? "—" : `${data.rejectionRate}%`,
      sub: "Rejected ÷ inspected",
      icon: Percent,
      tone:
        data.rejectionRate != null && data.rejectionRate > 5
          ? "negative"
          : "default",
    },
    {
      label: "Traceability",
      value: data.traceabilityPct == null ? "—" : `${data.traceabilityPct}%`,
      sub: "Batch / serial captured",
      icon: ScanBarcode,
      tone:
        data.traceabilityPct != null && data.traceabilityPct < 100
          ? "warning"
          : "positive",
    },
  ];

  // Headline four for the list page: value received, accepted, rejected, and
  // held for inspection. Rejection-rate / traceability / damaged live on the
  // full grid.
  const shown = compact ? items.slice(0, 4) : items;

  return (
    <section className="mb-6 space-y-3">
      <h2 className="text-sm font-semibold text-muted-foreground">
        Goods Receiving &amp; Inventory Control
      </h2>
      <StatCards items={shown} />
    </section>
  );
}
