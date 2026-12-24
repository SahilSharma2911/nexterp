"use client";

import Link from "next/link";
import type { ColumnDef } from "@tanstack/react-table";
import { Badge } from "@/components/ui/badge";
import { sortableHeader } from "@/components/data-table/sortable-header";
import { DocStatusBadge } from "@/components/doc-status-badge";
import { APPROVER_LABELS } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import { fmtMoney, fmtQty } from "@/lib/format";
import {
  BOM_APPROVAL_LABELS,
  type BomApprovalStatus,
  type BomListItem,
} from "./schema";

const APPROVAL_STYLE: Record<BomApprovalStatus, string> = {
  DRAFT: "bg-muted text-muted-foreground",
  PENDING: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  APPROVED: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
  REJECTED: "bg-red-500/15 text-red-600 dark:text-red-400",
};

export const columns: ColumnDef<BomListItem>[] = [
  {
    accessorKey: "name",
    header: sortableHeader<BomListItem>("name", "BOM"),
    cell: ({ row }) => (
      <span>
        <Link
          href={`/manufacturing/bom/${row.original.id}`}
          className="font-mono text-xs font-medium text-primary hover:underline"
        >
          {row.original.name}
        </Link>
        <span className="ml-2 text-xs text-muted-foreground">
          v{row.original.version}
        </span>
      </span>
    ),
  },
  {
    id: "finished",
    header: "Finished Item",
    cell: ({ row }) => (
      <span>
        <span className="font-mono text-xs">{row.original.itemCode}</span>
        <span className="ml-2 text-muted-foreground">
          {row.original.itemName}
        </span>
      </span>
    ),
  },
  {
    accessorKey: "quantity",
    header: sortableHeader<BomListItem>("quantity", "Qty"),
    cell: ({ row }) => (
      <span className="tabular-nums">{fmtQty(row.original.quantity)}</span>
    ),
  },
  {
    accessorKey: "componentCount",
    header: "Components",
    cell: ({ row }) => (
      <span className="tabular-nums">{row.original.componentCount}</span>
    ),
  },
  {
    accessorKey: "totalCost",
    header: sortableHeader<BomListItem>("totalCost", "Cost / unit"),
    cell: ({ row }) => (
      <span className="tabular-nums">{fmtMoney(row.original.totalCost)}</span>
    ),
  },
  {
    id: "batchCost",
    header: "Total cost",
    cell: ({ row }) => (
      <span className="tabular-nums" title={`for ${row.original.quantity}`}>
        {fmtMoney(row.original.totalCost * row.original.quantity)}
      </span>
    ),
  },
  {
    id: "flags",
    header: "",
    cell: ({ row }) =>
      row.original.isDefault ? (
        <Badge variant="outline">Default</Badge>
      ) : null,
  },
  {
    accessorKey: "status",
    header: "Status",
    cell: ({ row }) =>
      row.original.status === "CANCELLED" ? (
        <DocStatusBadge status={row.original.status} />
      ) : (
        <div className="flex flex-col gap-0.5">
          <span
            className={cn(
              "inline-flex w-fit rounded px-2 py-0.5 text-xs font-medium",
              APPROVAL_STYLE[row.original.approvalStatus],
            )}
          >
            {BOM_APPROVAL_LABELS[row.original.approvalStatus]}
          </span>
          {(row.original.approvalStatus === "PENDING" ||
            row.original.approvalStatus === "DRAFT") && (
            <span className="text-[11px] text-muted-foreground">
              Review by {APPROVER_LABELS.bom}
            </span>
          )}
        </div>
      ),
  },
];
