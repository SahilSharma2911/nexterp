"use client";

import Link from "next/link";
import type { ColumnDef } from "@tanstack/react-table";
import { Badge } from "@/components/ui/badge";
import { SortHeader } from "@/components/data-table/sort-header";
import { fmtMoney, fmtQty, fmtDateTime } from "@/lib/format";
import type { DealerAllocationRow } from "@/lib/services/dealer-stock";

const STATUS_STYLE: Record<string, string> = {
  PENDING: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400",
  APPROVED: "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-400",
  PARTIALLY_APPROVED: "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-400",
  IN_TRANSIT: "border-indigo-500/30 bg-indigo-500/10 text-indigo-700 dark:text-indigo-400",
  RECEIVED: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  SUBMITTED: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  FULFILLED: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
};
const STATUS_LABEL: Record<string, string> = {
  PENDING: "Pending approval",
  APPROVED: "Approved",
  PARTIALLY_APPROVED: "Part-approved",
  IN_TRANSIT: "In transit",
  RECEIVED: "Received",
  SUBMITTED: "Posted",
  FULFILLED: "Fulfilled",
};

const hrefFor = (r: DealerAllocationRow) =>
  r.kind === "request"
    ? `/stock/item-requests/${r.id}`
    : `/stock/allocation/${r.id}`;

export const allocationColumns: ColumnDef<DealerAllocationRow>[] = [
  {
    accessorKey: "ref",
    header: ({ column }) => <SortHeader column={column} label="Ref" />,
    cell: ({ row }) => (
      <Link
        href={hrefFor(row.original)}
        className="font-mono text-xs font-medium text-primary hover:underline"
      >
        {row.original.ref}
      </Link>
    ),
  },
  {
    accessorKey: "at",
    header: ({ column }) => <SortHeader column={column} label="When" />,
    cell: ({ row }) => (
      <span className="whitespace-nowrap text-muted-foreground">
        {fmtDateTime(row.original.at)}
      </span>
    ),
  },
  {
    accessorKey: "direction",
    header: "Direction",
    cell: ({ row }) => {
      const allocate = row.original.direction === "ALLOCATE";
      return (
        <Badge
          variant="outline"
          className={
            allocate
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
              : "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400"
          }
        >
          {allocate ? "Allocated" : "Returned"}
        </Badge>
      );
    },
  },
  {
    accessorKey: "dealerName",
    header: ({ column }) => <SortHeader column={column} label="Dealer" />,
    cell: ({ row }) =>
      row.original.dealerId ? (
        <Link
          href={`/dms/dealers/${row.original.dealerId}`}
          className="text-primary hover:underline"
        >
          {row.original.dealerName}
        </Link>
      ) : (
        (row.original.dealerName ?? "—")
      ),
  },
  {
    accessorKey: "itemsLabel",
    header: "Items",
    cell: ({ row }) => row.original.itemsLabel,
  },
  {
    accessorKey: "qty",
    header: ({ column }) => <SortHeader column={column} label="Qty" />,
    cell: ({ row }) => (
      <span className="tabular-nums">{fmtQty(row.original.qty)}</span>
    ),
  },
  {
    accessorKey: "value",
    header: ({ column }) => <SortHeader column={column} label="Value" />,
    cell: ({ row }) =>
      row.original.kind === "request" ? (
        <span className="text-muted-foreground">—</span>
      ) : (
        <span className="tabular-nums">{fmtMoney(row.original.value)}</span>
      ),
  },
  {
    accessorKey: "status",
    header: "Status",
    cell: ({ row }) => (
      <Badge
        variant="outline"
        className={STATUS_STYLE[row.original.status] ?? "text-muted-foreground"}
      >
        {STATUS_LABEL[row.original.status] ?? row.original.status}
      </Badge>
    ),
  },
];
