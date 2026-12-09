"use client";

import {
  ArrowDownLeft,
  ArrowUpRight,
  Building2,
  ClipboardList,
  ShoppingBag,
  ShoppingCart,
  Users,
} from "lucide-react";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
import { fmtMoney } from "@/lib/format";

export type InventoryTradeData = {
  buying: {
    monthPurchases: number;
    openPoCount: number;
    openPoValue: number;
    payables: number;
    suppliersApproved: number;
  };
  selling: {
    monthSales: number;
    openSoCount: number;
    openSoValue: number;
    receivables: number;
    customersApproved: number;
  };
};

// Stock Trade on the Inventory & Supply dashboard: what's being bought in
// (supply) and sold out (demand), straight from the Buying & Selling modules.
export function InventoryTrade({ d }: { d: InventoryTradeData }) {
  const buying: StatItem[] = [
    { label: "Purchases · this month", value: fmtMoney(d.buying.monthPurchases), icon: ShoppingCart, color: "blue", href: "/buying/purchase-order" },
    {
      label: "Open purchase orders",
      value: d.buying.openPoCount,
      icon: ClipboardList,
      href: "/buying/purchase-order?status=TO_FULFILL",
      sub: `${fmtMoney(d.buying.openPoValue)} on order`,
    },
    { label: "Payables", value: fmtMoney(d.buying.payables), icon: ArrowUpRight, color: "orange", href: "/accounts/purchase-invoice" },
    { label: "Approved suppliers", value: d.buying.suppliersApproved, icon: Building2, color: "teal", href: "/buying/suppliers" },
  ];
  const selling: StatItem[] = [
    { label: "Sales · this month", value: fmtMoney(d.selling.monthSales), icon: ShoppingBag, color: "green", href: "/selling/sales-order" },
    {
      label: "Open sales orders",
      value: d.selling.openSoCount,
      icon: ClipboardList,
      href: "/selling/sales-order?status=TO_FULFILL",
      sub: `${fmtMoney(d.selling.openSoValue)} to deliver`,
    },
    { label: "Receivables", value: fmtMoney(d.selling.receivables), icon: ArrowDownLeft, color: "violet", href: "/accounts/sales-invoice" },
    { label: "Approved customers", value: d.selling.customersApproved, icon: Users, color: "teal", href: "/selling/customers" },
  ];

  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
          Buying — supply in
        </p>
        <StatCards items={buying} count={4} />
      </div>
      <div className="space-y-1.5">
        <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
          Selling — demand out
        </p>
        <StatCards items={selling} count={4} />
      </div>
    </div>
  );
}
