"use client";

import Link from "next/link";
import type { ColumnDef } from "@tanstack/react-table";
import { Badge } from "@/components/ui/badge";
import { sortableHeader } from "@/components/data-table/sortable-header";
import { CellAction } from "./cell-action";
import type { StorageBin } from "./schema";

export const columns: ColumnDef<StorageBin>[] = [
  {
    accessorKey: "code",
    header: sortableHeader<StorageBin>("code", "Bin"),
    cell: ({ row }) => (
      <Link
        href={`/stock/bins/${row.original.id}`}
        className="font-medium text-primary hover:underline"
      >
        {row.original.code}
      </Link>
    ),
  },
  {
    accessorKey: "name",
    header: sortableHeader<StorageBin>("name", "Name"),
    cell: ({ row }) =>
      row.original.name ?? <span className="text-muted-foreground">—</span>,
  },
  {
    id: "rack",
    header: "Rack",
    cell: ({ row }) => row.original.rackCode,
  },
  {
    id: "warehouse",
    header: "Warehouse",
    cell: ({ row }) => row.original.warehouseName,
  },
  {
    id: "items",
    header: "Items",
    cell: ({ row }) => row.original.itemCount,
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
    cell: ({ row }) => <CellAction bin={row.original} />,
  },
];
