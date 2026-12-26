"use client";

import Link from "next/link";
import type { ColumnDef } from "@tanstack/react-table";
import { sortableHeader } from "@/components/data-table/sortable-header";
import { OrderStatusBadge } from "@/components/order-status-badge";
import { cn } from "@/lib/utils";
import { fmtMoney, fmtQty } from "@/lib/format";
import {
  PO_APPROVAL_LABELS,
  type OrderApprovalStatus,
  type PurchaseOrderListItem,
} from "./schema";

const APPROVAL_STYLE: Record<OrderApprovalStatus, string> = {
  DRAFT: "bg-muted text-muted-foreground",
  PENDING: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  APPROVED: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
  REJECTED: "bg-red-500/15 text-red-600 dark:text-red-400",
};

export const columns: ColumnDef<PurchaseOrderListItem>[] = [
  {
    accessorKey: "name",
    header: sortableHeader<PurchaseOrderListItem>("name", "Order"),
    cell: ({ row }) => (
      <Link
        href={`/buying/purchase-order/${row.original.id}`}
        className="font-mono text-xs font-medium text-primary hover:underline"
      >
        {row.original.name}
      </Link>
    ),
  },
  {
    accessorKey: "supplier",
    header: "Supplier",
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
    header: sortableHeader<PurchaseOrderListItem>("totalQty", "Total Qty"),
    cell: ({ row }) => (
      <span className="tabular-nums">{fmtQty(row.original.totalQty)}</span>
    ),
  },
  {
    accessorKey: "totalAmount",
    header: sortableHeader<PurchaseOrderListItem>("totalAmount", "Amount"),
    cell: ({ row }) => (
      <span className="tabular-nums">{fmtMoney(row.original.grandTotal)}</span>
    ),
  },
  {
    id: "approval",
    header: "Approval",
    cell: ({ row }) => (
      <div className="flex flex-col gap-0.5">
        <span
          className={cn(
            "inline-flex w-fit rounded px-2 py-0.5 text-xs font-medium",
            APPROVAL_STYLE[row.original.approvalStatus],
          )}
        >
          {PO_APPROVAL_LABELS[row.original.approvalStatus]}
        </span>
        {(row.original.approvalStatus === "PENDING" ||
          row.original.approvalStatus === "DRAFT") && (
          <span className="text-[11px] text-muted-foreground">
            Review by {row.original.requiresFinanceApproval ? "Finance" : "Director"}
          </span>
        )}
      </div>
    ),
  },
  {
    id: "receipt",
    header: "Receipt",
    cell: ({ row }) => (
      <span className="flex items-center gap-1.5">
        <OrderStatusBadge status={row.original.status} />
        {row.original.delayed && (
          <span className="text-xs font-medium text-red-600">late</span>
        )}
      </span>
    ),
  },
];
