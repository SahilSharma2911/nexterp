"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { Badge } from "@/components/ui/badge";
import { SortHeader } from "@/components/data-table/sort-header";
import { fmtDateTime, fmtQty } from "@/lib/format";

export type OutgoingRow = {
  id: string;
  name: string;
  dealerName: string;
  itemsLabel: string;
  qty: number;
  status: string;
  at: string;
};

const TONE: Record<string, string> = {
  IN_TRANSIT: "bg-indigo-500/15 text-indigo-600 dark:text-indigo-400",
  RECEIVED: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
};
const LABEL: Record<string, string> = {
  IN_TRANSIT: "In transit",
  RECEIVED: "Received",
};

export const portalOutgoingColumns: ColumnDef<OutgoingRow>[] = [
  {
    accessorKey: "name",
    header: ({ column }) => <SortHeader column={column} label="Reference" />,
    cell: ({ row }) => (
      <span className="font-mono text-xs">{row.original.name}</span>
    ),
  },
  {
    accessorKey: "dealerName",
    header: ({ column }) => <SortHeader column={column} label="Dealer" />,
    cell: ({ row }) => <span className="font-medium">{row.original.dealerName}</span>,
  },
  {
    accessorKey: "itemsLabel",
    header: "Items",
    cell: ({ row }) => (
      <span className="text-muted-foreground">{row.original.itemsLabel}</span>
    ),
  },
  {
    accessorKey: "qty",
    header: ({ column }) => <SortHeader column={column} label="Qty" />,
    cell: ({ row }) => (
      <span className="tabular-nums">{fmtQty(row.original.qty)}</span>
    ),
  },
  {
    accessorKey: "status",
    header: "Status",
    cell: ({ row }) => (
      <Badge variant="secondary" className={TONE[row.original.status] ?? ""}>
        {LABEL[row.original.status] ?? row.original.status.toLowerCase()}
      </Badge>
    ),
  },
  {
    accessorKey: "at",
    header: ({ column }) => <SortHeader column={column} label="Date" />,
    cell: ({ row }) => (
      <span className="whitespace-nowrap text-muted-foreground">
        {fmtDateTime(row.original.at)}
      </span>
    ),
  },
];
