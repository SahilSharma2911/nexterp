"use client";

import Link from "next/link";
import type { ColumnDef } from "@tanstack/react-table";
import { Badge } from "@/components/ui/badge";
import { ClientDataTable } from "@/components/data-table/client-data-table";
import { SortHeader } from "@/components/data-table/sort-header";
import type { DealerWarrantyRow } from "@/lib/services/portal-warranties";

const fmtDate = (v: string) =>
  new Date(v).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });

const STATUS_TONE: Record<string, string> = {
  ACTIVE: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
  EXPIRED: "bg-muted text-muted-foreground",
  VOID: "bg-rose-500/15 text-rose-600 dark:text-rose-400",
  TRANSFERRED: "bg-sky-500/15 text-sky-600 dark:text-sky-400",
};

const columns: ColumnDef<DealerWarrantyRow>[] = [
  {
    accessorKey: "certNo",
    header: ({ column }) => <SortHeader column={column} label="Certificate" />,
    cell: ({ row }) => (
      <Link
        href={`/portal/warranties/${row.original.id}`}
        className="font-mono text-xs font-medium text-primary hover:underline"
      >
        {row.original.certNo}
      </Link>
    ),
  },
  {
    accessorKey: "model",
    header: ({ column }) => <SortHeader column={column} label="Vehicle" />,
    cell: ({ row }) => (
      <span>
        <span className="font-medium">
          {row.original.model}
          {row.original.variant ? ` · ${row.original.variant}` : ""}
        </span>
        <span className="block font-mono text-[11px] text-muted-foreground">{row.original.vin}</span>
      </span>
    ),
  },
  {
    accessorKey: "customerName",
    header: ({ column }) => <SortHeader column={column} label="Customer" />,
    cell: ({ row }) => <span>{row.original.customerName ?? "—"}</span>,
  },
  {
    accessorKey: "planName",
    header: "Plan",
    cell: ({ row }) => (
      <span className="text-muted-foreground">{row.original.planName ?? "Standard OEM"}</span>
    ),
  },
  {
    accessorKey: "status",
    header: "Status",
    cell: ({ row }) => (
      <Badge variant="secondary" className={STATUS_TONE[row.original.status] ?? ""}>
        {row.original.status}
      </Badge>
    ),
  },
  {
    accessorKey: "deliveryDate",
    header: ({ column }) => <SortHeader column={column} label="Registered" />,
    cell: ({ row }) => (
      <span className="text-muted-foreground">{fmtDate(row.original.deliveryDate)}</span>
    ),
  },
];

export function PortalWarrantiesTable({ data }: { data: DealerWarrantyRow[] }) {
  return (
    <ClientDataTable
      columns={columns}
      data={data}
      searchPlaceholder="Search cert, VIN, customer…"
      emptyMessage="No warranties match your search."
    />
  );
}
