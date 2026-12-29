"use client";

import Link from "next/link";
import type { ColumnDef } from "@tanstack/react-table";
import { ClientDataTable } from "@/components/data-table/client-data-table";
import { SortHeader } from "@/components/data-table/sort-header";
import { Badge } from "@/components/ui/badge";
import { fmtMoney } from "@/lib/format";
import type { NetworkCustomerRow } from "@/lib/services/network-customers";

const fmtDate = (v: string | null) =>
  v ? new Date(v).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "—";

const columns: ColumnDef<NetworkCustomerRow>[] = [
  {
    accessorKey: "customerName",
    header: ({ column }) => <SortHeader column={column} label="Customer" />,
    cell: ({ row }) => (
      <Link
        href={`/dms/customers/${row.original.id}`}
        className="font-medium text-primary hover:underline"
      >
        {row.original.customerName}
      </Link>
    ),
  },
  {
    id: "contact",
    header: "Contact",
    cell: ({ row }) => (
      <span className="text-muted-foreground">
        {[row.original.phone, row.original.email, row.original.city].filter(Boolean).join(" · ") || "—"}
      </span>
    ),
  },
  {
    id: "sellers",
    header: "Sold by",
    cell: ({ row }) => {
      const s = row.original.sellers;
      if (s.length === 0) return <span className="text-muted-foreground">—</span>;
      return (
        <div className="flex flex-wrap gap-1">
          {s.slice(0, 2).map((name) => (
            <Badge key={name} variant="secondary" className="font-normal">
              {name}
            </Badge>
          ))}
          {s.length > 2 && (
            <Badge variant="outline" className="font-normal">
              +{s.length - 2}
            </Badge>
          )}
        </div>
      );
    },
  },
  {
    accessorKey: "vehicleCount",
    header: ({ column }) => <SortHeader column={column} label="Vehicles" />,
    cell: ({ row }) => <span className="tabular-nums">{row.original.vehicleCount}</span>,
  },
  {
    accessorKey: "partSaleCount",
    header: ({ column }) => <SortHeader column={column} label="Parts" />,
    cell: ({ row }) => <span className="tabular-nums">{row.original.partSaleCount}</span>,
  },
  {
    accessorKey: "totalValue",
    header: ({ column }) => <SortHeader column={column} label="Total" />,
    cell: ({ row }) => <span className="tabular-nums">{fmtMoney(row.original.totalValue)}</span>,
  },
  {
    accessorKey: "lastActivityAt",
    header: ({ column }) => <SortHeader column={column} label="Last sale" />,
    cell: ({ row }) => (
      <span className="text-muted-foreground">{fmtDate(row.original.lastActivityAt)}</span>
    ),
  },
];

export function NetworkCustomersTable({ data }: { data: NetworkCustomerRow[] }) {
  return (
    <ClientDataTable
      columns={columns}
      data={data}
      searchPlaceholder="Search customers by name, phone, email…"
      emptyMessage="No customers match your search."
    />
  );
}
