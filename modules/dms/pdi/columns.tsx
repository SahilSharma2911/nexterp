"use client";

import Link from "next/link";
import type { ColumnDef } from "@tanstack/react-table";
import { sortableHeader } from "@/components/data-table/sortable-header";
import { cn } from "@/lib/utils";
import { fmtDateTime } from "@/lib/format";
import {
  PDI_STATUS_LABELS,
  type PdiListItem,
  type PdiStatus,
} from "./schema";

const statusStyle: Record<PdiStatus, string> = {
  SCHEDULED: "bg-sky-500/15 text-sky-600 dark:text-sky-400",
  IN_PROGRESS: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
  PASSED: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
  FAILED: "bg-red-500/15 text-red-600 dark:text-red-400",
  SIGNED_OFF: "bg-emerald-600/15 text-emerald-700 dark:text-emerald-400",
  CANCELLED: "bg-muted text-muted-foreground",
};

export function PdiStatusBadge({ status }: { status: PdiStatus }) {
  return (
    <span
      className={cn(
        "inline-flex rounded px-2 py-0.5 text-xs font-medium",
        statusStyle[status],
      )}
    >
      {PDI_STATUS_LABELS[status]}
    </span>
  );
}

// Thin inline progress bar used in the list + detail KPI strip.
export function MiniProgress({ value }: { value: number }) {
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 w-24 overflow-hidden rounded-full bg-muted">
        <div
          className={cn(
            "h-full rounded-full",
            value >= 100 ? "bg-emerald-500" : "bg-primary",
          )}
          style={{ width: `${Math.min(100, value)}%` }}
        />
      </div>
      <span className="text-xs tabular-nums text-muted-foreground">
        {value}%
      </span>
    </div>
  );
}

export const columns: ColumnDef<PdiListItem>[] = [
  {
    accessorKey: "name",
    header: sortableHeader<PdiListItem>("name", "PDI"),
    cell: ({ row }) => (
      <Link
        href={`/dms/pdi/${row.original.id}`}
        className="font-mono text-xs font-medium text-primary hover:underline"
      >
        {row.original.name}
      </Link>
    ),
  },
  {
    accessorKey: "vehicle",
    header: "Vehicle",
    cell: ({ row }) => (
      <span>
        <span className="font-mono text-xs">{row.original.vin}</span>
        <span className="ml-2 text-muted-foreground">
          {[row.original.model, row.original.variant]
            .filter(Boolean)
            .join(" ")}
        </span>
      </span>
    ),
  },
  {
    id: "inspector",
    header: "Inspector",
    cell: ({ row }) =>
      row.original.inspector ? (
        <span className="text-sm">{row.original.inspector}</span>
      ) : (
        <span className="text-muted-foreground">—</span>
      ),
  },
  {
    id: "progress",
    header: "Progress",
    cell: ({ row }) => <MiniProgress value={row.original.progress} />,
  },
  {
    id: "checks",
    header: "Checks",
    cell: ({ row }) => (
      <span className="flex items-center gap-2 text-xs tabular-nums">
        <span className="text-emerald-600 dark:text-emerald-400">
          {row.original.passCount} pass
        </span>
        {row.original.failCount > 0 && (
          <span className="text-red-600 dark:text-red-400">
            {row.original.failCount} fail
          </span>
        )}
        {row.original.openDefects > 0 && (
          <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-amber-600 dark:text-amber-400">
            {row.original.openDefects} defects
          </span>
        )}
      </span>
    ),
  },
  {
    accessorKey: "createdAt",
    header: sortableHeader<PdiListItem>("createdAt", "Created"),
    cell: ({ row }) => (
      <span className="text-sm text-muted-foreground">
        {fmtDateTime(row.original.createdAt)}
      </span>
    ),
  },
  {
    accessorKey: "status",
    header: "Status",
    cell: ({ row }) => <PdiStatusBadge status={row.original.status} />,
  },
];
