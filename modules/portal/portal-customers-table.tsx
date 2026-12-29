"use client";

import Link from "next/link";
import type { ColumnDef } from "@tanstack/react-table";
import { ClientDataTable } from "@/components/data-table/client-data-table";
import { SortHeader } from "@/components/data-table/sort-header";
import { fmtMoney } from "@/lib/format";
import type { DealerCustomerRow } from "@/lib/services/portal-customers";

const fmtDate = (v: string | null) =>
  v ? new Date(v).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "—";

const columns: ColumnDef<DealerCustomerRow>[] = [
  {
    accessorKey: "customerName",
    header: ({ column }) => <SortHeader column={column} label="Customer" />,
    cell: ({ row }) => (
      <Link
        href={`/portal/customers/${row.original.id}`}
        className="font-medium text-primary hover:underline"
      >
        {row.original.customerName}
      </Link>
    ),
  },
  {
    accessorKey: "phone",
    header: "Contact",
    cell: ({ row }) => (
      <span className="text-muted-foreground">
        {[row.original.phone, row.original.city].filter(Boolean).join(" · ") || "—"}
      </span>
    ),
  },
  {
    accessorKey: "vehicleCount",
    header: ({ column }) => <SortHeader column={column} label="Vehicles" />,
    cell: ({ row }) => <span className="tabular-nums">{row.original.vehicleCount}</span>,
  },
  {
    accessorKey: "totalValue",
    header: ({ column }) => <SortHeader column={column} label="Total" />,
    cell: ({ row }) => <span className="tabular-nums">{fmtMoney(row.original.totalValue)}</span>,
  },
  {
    accessorKey: "lastDeliveredAt",
    header: ({ column }) => <SortHeader column={column} label="Last delivery" />,
    cell: ({ row }) => (
      <span className="text-muted-foreground">{fmtDate(row.original.lastDeliveredAt)}</span>
    ),
  },
];

export function PortalCustomersTable({ data }: { data: DealerCustomerRow[] }) {
  return (
    <ClientDataTable
      columns={columns}
      data={data}
      searchPlaceholder="Search customers by name…"
      emptyMessage="No customers match your search."
    />
  );
}
