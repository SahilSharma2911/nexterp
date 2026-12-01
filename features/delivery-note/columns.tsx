"use client";

import Link from "next/link";
import type { ColumnDef } from "@tanstack/react-table";
import { sortableHeader } from "@/components/data-table/sortable-header";
import { DocStatusBadge } from "@/components/doc-status-badge";
import { cn } from "@/lib/utils";
import { fmtMoney, fmtQty, fmtDateTime } from "@/lib/format";
import {
  DELIVERY_STATUS_LABELS,
  type DeliveryStatus,
  type DeliveryNoteListItem,
} from "./schema";

const DELIVERY_STYLE: Record<DeliveryStatus, string> = {
  NOT_DISPATCHED: "bg-muted text-muted-foreground",
  DISPATCHED: "bg-sky-500/15 text-sky-700 dark:text-sky-400",
  IN_TRANSIT: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  DELIVERED: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
  EXCEPTION: "bg-red-500/15 text-red-600 dark:text-red-400",
};

export const columns: ColumnDef<DeliveryNoteListItem>[] = [
  {
    accessorKey: "name",
    header: sortableHeader<DeliveryNoteListItem>("name", "Note"),
    cell: ({ row }) => (
      <Link
        href={`/selling/delivery-note/${row.original.id}`}
        className="font-mono text-xs font-medium text-primary hover:underline"
      >
        {row.original.name}
      </Link>
    ),
  },
  { accessorKey: "customer", header: "Customer" },
  { accessorKey: "warehouse", header: "Warehouse" },
  {
    accessorKey: "totalQty",
    header: sortableHeader<DeliveryNoteListItem>("totalQty", "Qty"),
    cell: ({ row }) => (
      <span className="tabular-nums">{fmtQty(row.original.totalQty)}</span>
    ),
  },
  {
    accessorKey: "totalAmount",
    header: sortableHeader<DeliveryNoteListItem>("totalAmount", "Amount"),
    cell: ({ row }) => (
      <span className="tabular-nums">{fmtMoney(row.original.totalAmount)}</span>
    ),
  },
  {
    accessorKey: "postingAt",
    header: sortableHeader<DeliveryNoteListItem>("postingAt", "Posted"),
    cell: ({ row }) => (
      <span className="text-sm text-muted-foreground">
        {fmtDateTime(row.original.postingAt)}
      </span>
    ),
  },
  {
    accessorKey: "status",
    header: "Status",
    cell: ({ row }) => <DocStatusBadge status={row.original.status} />,
  },
  {
    id: "delivery",
    header: "Delivery",
    cell: ({ row }) =>
      row.original.status === "SUBMITTED" ? (
        <span
          className={cn(
            "inline-flex rounded px-2 py-0.5 text-xs font-medium",
            DELIVERY_STYLE[row.original.deliveryStatus],
          )}
        >
          {DELIVERY_STATUS_LABELS[row.original.deliveryStatus]}
        </span>
      ) : (
        <span className="text-muted-foreground">—</span>
      ),
  },
];
