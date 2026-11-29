"use client";

import Link from "next/link";
import type { ColumnDef } from "@tanstack/react-table";
import { sortableHeader } from "@/components/data-table/sortable-header";
import { DocStatusBadge } from "@/components/doc-status-badge";
import type { PlanListItem } from "./schema";

function fmtDate(iso: string | null) {
  return iso ? new Date(iso).toLocaleDateString() : "—";
}

export const columns: ColumnDef<PlanListItem>[] = [
  {
    accessorKey: "name",
    header: sortableHeader<PlanListItem>("name", "Plan"),
    cell: ({ row }) => (
      <Link
        href={`/manufacturing/production-plans/${row.original.id}`}
        className="font-mono text-xs font-medium text-primary hover:underline"
      >
        {row.original.name}
      </Link>
    ),
  },
  {
    id: "window",
    header: "Window",
    cell: ({ row }) => (
      <span className="text-xs text-muted-foreground">
        {fmtDate(row.original.fromDate)} → {fmtDate(row.original.toDate)}
      </span>
    ),
  },
  {
    accessorKey: "lineCount",
    header: "Lines",
    cell: ({ row }) => (
      <span className="tabular-nums">{row.original.lineCount}</span>
    ),
  },
  {
    id: "generated",
    header: "Work Orders",
    cell: ({ row }) => (
      <span className="tabular-nums text-muted-foreground">
        {row.original.generatedCount}/{row.original.lineCount}
      </span>
    ),
  },
  {
    accessorKey: "status",
    header: "Status",
    cell: ({ row }) => <DocStatusBadge status={row.original.status} />,
  },
];
