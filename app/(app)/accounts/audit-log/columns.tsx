"use client";

import Link from "next/link";
import type { ColumnDef } from "@tanstack/react-table";
import { ClientDataTable } from "@/components/data-table/client-data-table";
import { SortHeader } from "@/components/data-table/sort-header";
import { Badge } from "@/components/ui/badge";
import { fmtDateTime } from "@/lib/format";
import type { AuditLogRow } from "@/lib/services/audit-log";

const ENTITY_HREF: Record<string, (id: string) => string> = {
  Supplier: (id) => `/buying/suppliers/${id}`,
  Customer: (id) => `/selling/customers/${id}`,
  PurchaseOrder: (id) => `/buying/purchase-order/${id}`,
  SalesOrder: (id) => `/selling/sales-order/${id}`,
  Bom: (id) => `/manufacturing/bom/${id}`,
  SubsidyClaim: (id) => `/dms/subsidy-claims/${id}`,
  WarrantyClaim: (id) => `/dms/warranty-claims/${id}`,
  JobCard: (id) => `/dms/job-cards/${id}`,
};

const ACTION_TONE: Record<string, string> = {
  APPROVED: "border-green-500/30 bg-green-500/10 text-green-700 dark:text-green-400",
  REACTIVATED: "border-green-500/30 bg-green-500/10 text-green-700 dark:text-green-400",
  REJECTED: "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-400",
  SUSPENDED: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400",
  CANCELLED: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400",
};

export const columns: ColumnDef<AuditLogRow>[] = [
  {
    accessorKey: "createdAt",
    header: ({ column }) => <SortHeader column={column} label="When" />,
    cell: ({ row }) => (
      <span className="whitespace-nowrap text-muted-foreground">
        {fmtDateTime(row.original.createdAt)}
      </span>
    ),
  },
  {
    accessorKey: "entity",
    header: ({ column }) => <SortHeader column={column} label="Document" />,
    cell: ({ row }) => {
      const { entity, entityId, entityLabel } = row.original;
      const href = ENTITY_HREF[entity]?.(entityId);
      const label = entityLabel ?? entityId;
      return (
        <span>
          <span className="text-xs text-muted-foreground">{entity}</span>{" "}
          {href ? (
            <Link
              href={href}
              className="font-medium text-primary hover:underline"
            >
              {label}
            </Link>
          ) : (
            <span className="font-medium">{label}</span>
          )}
        </span>
      );
    },
  },
  {
    accessorKey: "action",
    header: ({ column }) => <SortHeader column={column} label="Action" />,
    cell: ({ row }) => (
      <Badge variant="outline" className={ACTION_TONE[row.original.action] ?? ""}>
        {row.original.action}
      </Badge>
    ),
  },
  {
    accessorKey: "actor",
    header: "By",
    cell: ({ row }) =>
      row.original.actor ?? <span className="text-muted-foreground">—</span>,
  },
  {
    accessorKey: "reason",
    header: "Reason",
    cell: ({ row }) =>
      row.original.reason ?? <span className="text-muted-foreground">—</span>,
  },
];

export function AuditLogTable({ data }: { data: AuditLogRow[] }) {
  return (
    <ClientDataTable
      columns={columns}
      data={data}
      searchPlaceholder="Search document, actor, reason…"
      emptyMessage="No governance actions recorded yet."
    />
  );
}
