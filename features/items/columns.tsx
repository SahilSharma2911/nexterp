"use client";

import Link from "next/link";
import type { ColumnDef } from "@tanstack/react-table";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { sortableHeader } from "@/components/data-table/sortable-header";
import { fmtMoney, fmtQty } from "@/lib/format";
import { ItemThumb } from "@/components/item-art";
import { CellAction } from "./cell-action";
import type { ItemListItem } from "./schema";

// Checkbox column for bulk actions (allocate to dealer, print barcodes).
export const selectColumn: ColumnDef<ItemListItem> = {
  id: "select",
  header: ({ table }) => (
    <Checkbox
      aria-label="Select all on this page"
      checked={
        table.getIsAllPageRowsSelected() ||
        (table.getIsSomePageRowsSelected() && "indeterminate")
      }
      onCheckedChange={(v) => table.toggleAllPageRowsSelected(!!v)}
    />
  ),
  cell: ({ row }) => (
    <Checkbox
      aria-label={`Select ${row.original.itemCode}`}
      checked={row.getIsSelected()}
      onCheckedChange={(v) => row.toggleSelected(!!v)}
    />
  ),
};

export const columns: ColumnDef<ItemListItem>[] = [
  {
    accessorKey: "itemCode",
    header: sortableHeader<ItemListItem>("itemCode", "Item Code"),
    cell: ({ row }) => (
      <Link
        href={`/stock/items/${row.original.id}`}
        className="font-mono text-xs font-medium text-primary hover:underline"
      >
        {row.original.itemCode}
      </Link>
    ),
  },
  {
    accessorKey: "itemName",
    header: sortableHeader<ItemListItem>("itemName", "Name"),
    cell: ({ row }) => (
      <span className="flex items-center gap-2.5">
        <ItemThumb
          imageUrl={row.original.imageUrl}
          name={row.original.itemName}
          group={row.original.itemGroup}
          className="size-9"
        />
        <span className="font-medium">{row.original.itemName}</span>
        {row.original.hasVariants && (
          <Badge variant="outline" className="text-[10px]">
            Template
          </Badge>
        )}
        {row.original.isVariant && (
          <Badge variant="outline" className="text-[10px]">
            Variant
          </Badge>
        )}
      </span>
    ),
  },
  {
    accessorKey: "itemGroup",
    header: sortableHeader<ItemListItem>("itemGroup", "Group"),
    cell: ({ row }) =>
      row.original.itemGroup ?? (
        <span className="text-muted-foreground">—</span>
      ),
  },
  {
    accessorKey: "brand",
    header: sortableHeader<ItemListItem>("brand", "Brand"),
    cell: ({ row }) =>
      row.original.brand ?? <span className="text-muted-foreground">—</span>,
  },
  {
    accessorKey: "stockUom",
    header: "UOM",
    cell: ({ row }) => (
      <span className="text-muted-foreground">{row.original.stockUom}</span>
    ),
  },
  {
    accessorKey: "onHand",
    header: () => <span className="block text-right">In stock</span>,
    cell: ({ row }) => {
      const { isStockItem, onHand, stockUom } = row.original;
      if (!isStockItem)
        return (
          <span className="block text-right text-xs text-muted-foreground">
            not tracked
          </span>
        );
      return (
        <span
          className={
            "block text-right tabular-nums " +
            (onHand > 0 ? "font-medium" : "text-muted-foreground")
          }
        >
          {fmtQty(onHand)}
          <span className="ml-1 text-xs text-muted-foreground">{stockUom}</span>
        </span>
      );
    },
  },
  {
    accessorKey: "valuationRate",
    header: sortableHeader<ItemListItem>("valuationRate", "Valuation"),
    cell: ({ row }) => (
      <span className="tabular-nums">{fmtMoney(row.original.valuationRate)}</span>
    ),
  },
  {
    id: "actions",
    cell: ({ row }) => <CellAction item={row.original} />,
  },
];
