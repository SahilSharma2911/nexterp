"use client";

import Link from "next/link";
import type { ColumnDef } from "@tanstack/react-table";
import { Badge } from "@/components/ui/badge";
import { sortableHeader } from "@/components/data-table/sortable-header";
import { CellAction } from "./cell-action";
import type { Rack } from "./schema";

export const columns: ColumnDef<Rack>[] = [
  {
    accessorKey: "code",
    header: sortableHeader<Rack>("code", "Rack"),
    cell: ({ row }) => (
      <Link
        href={`/stock/racks/${row.original.id}`}
        className="font-medium text-primary hover:underline"
      >
        {row.original.code}
      </Link>
    ),
  },
  {
    accessorKey: "name",
    header: sortableHeader<Rack>("name", "Name"),
    cell: ({ row }) =>
      row.original.name ?? <span className="text-muted-foreground">—</span>,
  },
  {
    id: "warehouse",
    header: "Warehouse",
    cell: ({ row }) => row.original.warehouseName,
  },
  {
    accessorKey: "aisle",
    header: "Aisle / Zone",
    cell: ({ row }) =>
      row.original.aisle ?? <span className="text-muted-foreground">—</span>,
  },
  {
    id: "bins",
    header: "Bins",
    cell: ({ row }) => row.original.binCount,
  },
  {
    id: "status",
    header: "Status",
    cell: ({ row }) =>
      row.original.disabled ? (
        <Badge variant="secondary">Disabled</Badge>
      ) : (
        <Badge>Active</Badge>
      ),
  },
  {
    id: "actions",
    cell: ({ row }) => <CellAction rack={row.original} />,
  },
];
