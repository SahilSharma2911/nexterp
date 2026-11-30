"use client";

import Link from "next/link";
import type { ColumnDef } from "@tanstack/react-table";
import { Badge } from "@/components/ui/badge";
import { sortableHeader } from "@/components/data-table/sortable-header";
import { cn } from "@/lib/utils";
import { CellAction } from "./cell-action";
import {
  PARTY_APPROVAL_LABELS,
  type PartyApprovalStatus,
  type Customer,
} from "./schema";

const APPROVAL_STYLE: Record<PartyApprovalStatus, string> = {
  DRAFT: "bg-muted text-muted-foreground",
  APPROVED: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
  REJECTED: "bg-red-500/15 text-red-600 dark:text-red-400",
  SUSPENDED: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
};

export const columns: ColumnDef<Customer>[] = [
  {
    accessorKey: "code",
    header: sortableHeader<Customer>("code", "Code"),
    cell: ({ row }) => (
      <Link
        href={`/selling/customers/${row.original.id}`}
        className="font-mono text-xs font-medium text-primary hover:underline"
      >
        {row.original.code ?? "—"}
      </Link>
    ),
  },
  {
    accessorKey: "customerName",
    header: sortableHeader<Customer>("customerName", "Customer"),
    cell: ({ row }) => (
      <Link
        href={`/selling/customers/${row.original.id}`}
        className="font-medium hover:underline"
      >
        {row.original.customerName}
      </Link>
    ),
  },
  {
    accessorKey: "classification",
    header: sortableHeader<Customer>("classification", "Type"),
    cell: ({ row }) =>
      row.original.classification ?? (
        <span className="text-muted-foreground">—</span>
      ),
  },
  {
    accessorKey: "territory",
    header: sortableHeader<Customer>("territory", "Territory"),
    cell: ({ row }) =>
      row.original.territory ?? <span className="text-muted-foreground">—</span>,
  },
  {
    id: "approval",
    header: "Approval",
    cell: ({ row }) => (
      <span className="flex items-center gap-1.5">
        <span
          className={cn(
            "inline-flex rounded px-2 py-0.5 text-xs font-medium",
            APPROVAL_STYLE[row.original.approvalStatus],
          )}
        >
          {PARTY_APPROVAL_LABELS[row.original.approvalStatus]}
        </span>
        {row.original.disabled && <Badge variant="secondary">Disabled</Badge>}
      </span>
    ),
  },
  {
    id: "actions",
    cell: ({ row }) => <CellAction customer={row.original} />,
  },
];
