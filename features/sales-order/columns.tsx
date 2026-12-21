"use client";

import Link from "next/link";
import type { ColumnDef } from "@tanstack/react-table";
import { sortableHeader } from "@/components/data-table/sortable-header";
import { OrderStatusBadge } from "@/components/order-status-badge";
import { cn } from "@/lib/utils";
import { fmtMoney, fmtQty } from "@/lib/format";
import {
  SO_APPROVAL_LABELS,
  type OrderApprovalStatus,
  type SalesOrderListItem,
} from "./schema";

const APPROVAL_STYLE: Record<OrderApprovalStatus, string> = {
  DRAFT: "bg-muted text-muted-foreground",
  PENDING: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  APPROVED: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
  REJECTED: "bg-red-500/15 text-red-600 dark:text-red-400",
};

export const columns: ColumnDef<SalesOrderListItem>[] = [
  {
    accessorKey: "name",
    header: sortableHeader<SalesOrderListItem>("name", "Order"),
    cell: ({ row }) => (
      <Link
        href={`/selling/sales-order/${row.original.id}`}
        className="font-mono text-xs font-medium text-primary hover:underline"
      >
        {row.original.name}
      </Link>
    ),
  },
  {
    accessorKey: "customer",
    header: "Customer",
  },
  {
    accessorKey: "itemCount",
    header: "Items",
    cell: ({ row }) => (
      <span className="tabular-nums">{row.original.itemCount}</span>
    ),
  },
  {
    accessorKey: "totalQty",
    header: sortableHeader<SalesOrderListItem>("totalQty", "Total Qty"),
    cell: ({ row }) => (
      <span className="tabular-nums">{fmtQty(row.original.totalQty)}</span>
    ),
  },
  {
    accessorKey: "totalAmount",
    header: sortableHeader<SalesOrderListItem>("totalAmount", "Amount"),
    cell: ({ row }) => (
      <span className="tabular-nums">{fmtMoney(row.original.grandTotal)}</span>
    ),
  },
  {
    id: "approval",
    header: "Approval",
    cell: ({ row }) => (
      <div className="flex flex-col gap-0.5">
        <span className="flex items-center gap-1.5">
          <span
            className={cn(
              "inline-flex w-fit rounded px-2 py-0.5 text-xs font-medium",
              APPROVAL_STYLE[row.original.approvalStatus],
            )}
          >
            {SO_APPROVAL_LABELS[row.original.approvalStatus]}
          </span>
          {row.original.backordered && (
            <span className="text-xs font-medium text-orange-600">backorder</span>
          )}
        </span>
        {(row.original.approvalStatus === "PENDING" ||
          row.original.approvalStatus === "DRAFT") && (
          <span className="text-[11px] text-muted-foreground">
            Review by Director
          </span>
        )}
      </div>
    ),
  },
  {
    accessorKey: "status",
    header: "Fulfilment",
    cell: ({ row }) => <OrderStatusBadge status={row.original.status} />,
  },
];
