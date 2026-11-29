"use client";

import Link from "next/link";
import type { ColumnDef } from "@tanstack/react-table";
import { ClientDataTable } from "@/components/data-table/client-data-table";
import { SortHeader } from "@/components/data-table/sort-header";
import { fmtQty, fmtMoney } from "@/lib/format";
import type { DealerStockLine } from "@/lib/services/dealer-stock";

export const columns: ColumnDef<DealerStockLine>[] = [
  {
    accessorKey: "dealerName",
    header: ({ column }) => <SortHeader column={column} label="Dealer" />,
    cell: ({ row }) => (
      <Link
        href={`/dms/dealers/${row.original.dealerId}`}
        className="text-primary hover:underline"
      >
        <span className="font-mono text-xs text-muted-foreground">
          {row.original.dealerCode}
        </span>{" "}
        {row.original.dealerName}
      </Link>
    ),
  },
  {
    accessorKey: "warehouse",
    header: "Warehouse",
    cell: ({ row }) => (
      <Link
        href={`/stock/warehouses/${row.original.warehouseId}`}
        className="text-primary hover:underline"
      >
        {row.original.warehouse}
      </Link>
    ),
  },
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
    accessorKey: "qty",
    header: ({ column }) => <SortHeader column={column} label="On hand" />,
    cell: ({ row }) => (
      <span className="tabular-nums">
        {fmtQty(row.original.qty)} {row.original.uom}
      </span>
    ),
  },
  {
    accessorKey: "stockValue",
    header: ({ column }) => <SortHeader column={column} label="Value" />,
    cell: ({ row }) => (
      <span className="font-medium tabular-nums">
        {fmtMoney(row.original.stockValue)}
      </span>
    ),
  },
];

export function DealerStockLinesTable({ data }: { data: DealerStockLine[] }) {
  return (
    <ClientDataTable
      columns={columns}
      data={data}
      searchPlaceholder="Search dealer, warehouse or item…"
      emptyMessage="No stock in any dealer warehouse yet."
    />
  );
}
