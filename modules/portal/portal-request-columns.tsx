"use client";

import Link from "next/link";
import type { ColumnDef } from "@tanstack/react-table";
import { Badge } from "@/components/ui/badge";
import { SortHeader } from "@/components/data-table/sort-header";
import { fmtDateTime } from "@/lib/format";
import type { ItemRequestListItem } from "@/features/item-requests/schema";

const STATUS_TONE: Record<string, string> = {
  PENDING: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
  APPROVED: "bg-blue-500/15 text-blue-600 dark:text-blue-400",
  PARTIALLY_APPROVED: "bg-blue-500/15 text-blue-600 dark:text-blue-400",
  FULFILLED: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
  REJECTED: "bg-red-500/15 text-red-600 dark:text-red-400",
  CANCELLED: "bg-muted text-muted-foreground",
};

export const portalRequestColumns: ColumnDef<ItemRequestListItem>[] = [
  {
    accessorKey: "name",
    header: ({ column }) => <SortHeader column={column} label="Reference" />,
    cell: ({ row }) => (
      <Link
        href={`/portal/requests/${row.original.id}`}
        className="font-mono text-xs font-medium text-primary hover:underline"
      >
        {row.original.name}
      </Link>
    ),
  },
  {
    accessorKey: "createdAt",
    header: ({ column }) => <SortHeader column={column} label="Date" />,
    cell: ({ row }) => (
      <span className="text-muted-foreground">
        {fmtDateTime(row.original.createdAt)}
      </span>
    ),
  },
  {
    accessorKey: "lineCount",
    header: "Items",
    cell: ({ row }) => (
      <span className="tabular-nums">{row.original.lineCount}</span>
    ),
  },
  {
    accessorKey: "requestedQty",
    header: ({ column }) => <SortHeader column={column} label="Qty" />,
    cell: ({ row }) => (
      <span className="tabular-nums">{row.original.requestedQty}</span>
    ),
  },
  {
    accessorKey: "approvedQty",
    header: "Approved",
    cell: ({ row }) => (
      <span className="tabular-nums">{row.original.approvedQty}</span>
    ),
  },
  {
    accessorKey: "status",
    header: "Status",
    cell: ({ row }) => {
      const r = row.original;
      // Fulfilled splits into in-transit (awaiting receipt) vs received.
      if (r.status === "FULFILLED") {
        const received = !!r.receivedAt;
        return (
          <Badge
            className={
              received
                ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                : "bg-indigo-500/15 text-indigo-600 dark:text-indigo-400"
            }
            variant="secondary"
          >
            {received ? "received" : "in transit"}
          </Badge>
        );
      }
      return (
        <Badge className={STATUS_TONE[r.status] ?? ""} variant="secondary">
          {r.status.replace("_", " ").toLowerCase()}
        </Badge>
      );
    },
  },
];
