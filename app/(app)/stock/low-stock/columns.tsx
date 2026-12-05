"use client";

import Link from "next/link";
import type { ColumnDef } from "@tanstack/react-table";
import { ClientDataTable } from "@/components/data-table/client-data-table";
import { SortHeader } from "@/components/data-table/sort-header";
import { fmtQty } from "@/lib/format";
import type { LowStockRow } from "@/lib/services/stock-reports";

export const columns: ColumnDef<LowStockRow>[] = [
  {
    accessorKey: "itemCode",
    header: ({ column }) => <SortHeader column={column} label="Item" />,
    cell: ({ row }) => (
      <span>
        <Link
          href={`/stock/items/${row.original.itemId}`}
          className="font-mono text-xs font-medium text-primary hover:underline"
        >
          {row.original.itemCode}
        </Link>
        <span className="ml-2 text-muted-foreground">{row.original.itemName}</span>
      </span>
    ),
  },
  {
    accessorKey: "reorderLevel",
    header: ({ column }) => <SortHeader column={column} label="Reorder level" />,
    cell: ({ row }) => (
      <span className="tabular-nums">
        {fmtQty(row.original.reorderLevel)} {row.original.uom}
      </span>
    ),
  },
  {
    accessorKey: "onHand",
    header: ({ column }) => <SortHeader column={column} label="On hand" />,
    cell: ({ row }) => (
      <span className="tabular-nums text-red-600 dark:text-red-400">
        {fmtQty(row.original.onHand)} {row.original.uom}
      </span>
    ),
  },
  {
    accessorKey: "shortfall",
    header: ({ column }) => <SortHeader column={column} label="Order (shortfall)" />,
    cell: ({ row }) => (
      <span className="font-medium tabular-nums">
        {fmtQty(row.original.shortfall)} {row.original.uom}
      </span>
    ),
  },
  {
    accessorKey: "ordered",
    header: ({ column }) => <SortHeader column={column} label="On open POs" />,
    cell: ({ row }) => (
      <span className="tabular-nums text-muted-foreground">
        {fmtQty(row.original.ordered)} {row.original.uom}
      </span>
    ),
  },
  {
    accessorKey: "uncovered",
    header: ({ column }) => <SortHeader column={column} label="Still to order" />,
    cell: ({ row }) => (
      <span
        className={
          "font-medium tabular-nums " +
          (row.original.uncovered > 0 ? "text-red-600 dark:text-red-400" : "text-emerald-600")
        }
      >
        {fmtQty(row.original.uncovered)} {row.original.uom}
      </span>
    ),
  },
  {
    accessorKey: "defaultWarehouse",
    header: "Default warehouse",
    cell: ({ row }) =>
      row.original.defaultWarehouse ?? (
        <span className="text-muted-foreground">—</span>
      ),
  },
];

export function LowStockTable({ data }: { data: LowStockRow[] }) {
  return (
    <ClientDataTable
      columns={columns}
      data={data}
      searchPlaceholder="Search item…"
      emptyMessage="No items are below their reorder level. 🎉"
    />
  );
}
