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
  type Supplier,
} from "./schema";

const APPROVAL_STYLE: Record<PartyApprovalStatus, string> = {
  DRAFT: "bg-muted text-muted-foreground",
  APPROVED: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
  REJECTED: "bg-red-500/15 text-red-600 dark:text-red-400",
  SUSPENDED: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
};

export const columns: ColumnDef<Supplier>[] = [
  {
    accessorKey: "code",
    header: sortableHeader<Supplier>("code", "Code"),
    cell: ({ row }) => (
      <Link
        href={`/buying/suppliers/${row.original.id}`}
        className="font-mono text-xs font-medium text-primary hover:underline"
      >
        {row.original.code ?? "—"}
      </Link>
    ),
  },
  {
    accessorKey: "supplierName",
    header: sortableHeader<Supplier>("supplierName", "Supplier"),
    cell: ({ row }) => (
      <Link
        href={`/buying/suppliers/${row.original.id}`}
        className="font-medium hover:underline"
      >
        {row.original.supplierName}
      </Link>
    ),
  },
  {
    accessorKey: "category",
    header: sortableHeader<Supplier>("category", "Category"),
    cell: ({ row }) =>
      row.original.category ?? <span className="text-muted-foreground">—</span>,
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
    cell: ({ row }) => <CellAction supplier={row.original} />,
  },
];
