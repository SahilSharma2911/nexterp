"use client";

import Link from "next/link";
import type { ColumnDef } from "@tanstack/react-table";
import { cn } from "@/lib/utils";
import { fmtQty } from "@/lib/format";
import { sortableHeader } from "@/components/data-table/sortable-header";
import { CellAction } from "./cell-action";
import {
  RESERVATION_STATUS_LABELS,
  type Reservation,
  type ReservationStatus,
} from "./schema";

const STATUS_STYLE: Record<ReservationStatus, string> = {
  ACTIVE: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  RELEASED: "bg-muted text-muted-foreground",
  FULFILLED: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
};

function StatusBadge({ status }: { status: ReservationStatus }) {
  return (
    <span
      className={cn(
        "inline-flex rounded px-2 py-0.5 text-xs font-medium",
        STATUS_STYLE[status],
      )}
    >
      {RESERVATION_STATUS_LABELS[status]}
    </span>
  );
}

export const columns: ColumnDef<Reservation>[] = [
  {
    id: "item",
    header: "Item",
    cell: ({ row }) => (
      <span className="text-sm">
        <Link
          href={`/stock/items/${row.original.itemId}`}
          className="font-mono text-xs font-medium text-primary hover:underline"
        >
          {row.original.itemCode}
        </Link>
        <span className="ml-2 text-muted-foreground">
          {row.original.itemName}
        </span>
      </span>
    ),
  },
  {
    id: "warehouse",
    header: "Warehouse",
    cell: ({ row }) => (
      <Link
        href={`/stock/warehouses/${row.original.warehouseId}`}
        className="text-primary hover:underline"
      >
        {row.original.warehouseName}
      </Link>
    ),
  },
  {
    accessorKey: "qty",
    header: sortableHeader<Reservation>("qty", "Reserved Qty"),
    cell: ({ row }) => (
      <span className="font-medium tabular-nums">
        {fmtQty(row.original.qty)}
      </span>
    ),
  },
  {
    id: "reference",
    header: "Reference",
    cell: ({ row }) => {
      const t = row.original.referenceType;
      const n = row.original.referenceNo;
      if (!t && !n) return <span className="text-muted-foreground">—</span>;
      return (
        <span className="text-sm">
          {t}
          {n ? ` · ${n}` : ""}
        </span>
      );
    },
  },
  {
    accessorKey: "status",
    header: sortableHeader<Reservation>("status", "Status"),
    cell: ({ row }) => <StatusBadge status={row.original.status} />,
  },
  {
    id: "actions",
    cell: ({ row }) => <CellAction reservation={row.original} />,
  },
];
