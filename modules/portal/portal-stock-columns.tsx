"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { SortHeader } from "@/components/data-table/sort-header";
import { fmtMoney } from "@/lib/format";
import type { DealerStockLine } from "@/lib/services/dealer-stock";

export const portalStockColumns: ColumnDef<DealerStockLine>[] = [
  {
    accessorKey: "itemName",
    header: ({ column }) => <SortHeader column={column} label="Item" />,
    cell: ({ row }) => (
      <div>
        <div className="font-medium">{row.original.itemName}</div>
        <div className="font-mono text-xs text-muted-foreground">
          {row.original.itemCode}
        </div>
      </div>
    ),
  },
  {
    accessorKey: "itemGroup",
    header: "Category",
    cell: ({ row }) => (
      <span className="text-muted-foreground">{row.original.itemGroup ?? "—"}</span>
    ),
  },
  {
    accessorKey: "warehouse",
    header: "Warehouse",
    cell: ({ row }) => (
      <span className="text-muted-foreground">{row.original.warehouse}</span>
    ),
  },
  {
    accessorKey: "qty",
    header: ({ column }) => <SortHeader column={column} label="Qty" />,
    cell: ({ row }) => (
      <span className="tabular-nums">
        {row.original.qty}{" "}
        <span className="text-xs text-muted-foreground">{row.original.uom}</span>
      </span>
    ),
  },
  {
    accessorKey: "stockValue",
    header: ({ column }) => <SortHeader column={column} label="Value" />,
    cell: ({ row }) => (
      <span className="tabular-nums">{fmtMoney(row.original.stockValue)}</span>
    ),
  },
];
