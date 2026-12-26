"use client";

import Link from "next/link";
import type { ColumnDef } from "@tanstack/react-table";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { sortableHeader } from "@/components/data-table/sortable-header";
import { fmtMoney, fmtQty } from "@/lib/format";
import { ItemThumb } from "@/components/item-art";
import { CellAction } from "./cell-action";
import type { ItemListItem, ItemsTableMeta, StockSplit } from "./schema";

// Row links point into the section the table is rendered in (Items vs Products).
function metaBase(meta: unknown) {
  return (meta as ItemsTableMeta | undefined)?.basePath ?? "/stock/items";
}

// The bifurcation of on-hand (MoM #3): count leads, the split sits under it so
// "4 in stock" is the headline and value is secondary. Only non-zero buckets
// show, so a plainly-available item just reads "all available".
const SPLIT_PARTS: {
  key: keyof StockSplit;
  label: string;
  className: string;
}[] = [
  { key: "available", label: "free", className: "text-emerald-600 dark:text-emerald-400" },
  { key: "production", label: "production", className: "text-blue-600 dark:text-blue-400" },
  { key: "sale", label: "sale", className: "text-violet-600 dark:text-violet-400" },
  { key: "otherReserved", label: "allocated", className: "text-slate-500" },
  { key: "onHold", label: "on hold", className: "text-amber-600 dark:text-amber-400" },
  { key: "damaged", label: "damaged", className: "text-rose-600 dark:text-rose-400" },
];

function StockCell({ item }: { item: ItemListItem }) {
  const { isStockItem, onHand, stockUom, stock, location, producedQty, id } = item;
  if (!isStockItem)
    return (
      <span className="block text-right text-xs text-muted-foreground">
        not tracked
      </span>
    );
  const parts = SPLIT_PARTS.filter((p) => stock[p.key] > 0);
  // Where the on-hand sits: manufacturing teams vs ordinary stock (dealer-held
  // stock is already deducted from on-hand; shown separately for reference).
  const loc = location ?? { manufacturing: 0, inStock: 0, atDealers: 0 };
  // When everything on hand is free, don't repeat it as a "free" chip.
  const allFree = onHand > 0 && stock.available === onHand;
  return (
    <div className="flex flex-col items-end gap-0.5">
      <Link
        href={`/stock/items/${id}/units`}
        className={
          "tabular-nums hover:underline " +
          (onHand > 0 ? "font-semibold" : "text-muted-foreground")
        }
      >
        {fmtQty(onHand)}
        <span className="ml-1 text-xs font-normal text-muted-foreground">
          {stockUom}
        </span>
      </Link>
      {onHand > 0 && (
        <span className="flex flex-wrap justify-end gap-x-1.5 text-[11px] leading-tight">
          {allFree ? (
            <span className="text-emerald-600 dark:text-emerald-400">all available</span>
          ) : (
            parts.map((p, i) => (
              <span key={p.key} className={p.className}>
                {fmtQty(stock[p.key])} {p.label}
                {i < parts.length - 1 && (
                  <span className="text-muted-foreground"> ·</span>
                )}
              </span>
            ))
          )}
        </span>
      )}
      {(loc.manufacturing > 0 || loc.inStock > 0 || loc.atDealers > 0) && (
        <span className="flex flex-wrap justify-end gap-x-1.5 text-[11px] leading-tight text-muted-foreground">
          {loc.manufacturing > 0 && (
            <span>
              <span className="font-medium text-foreground">{fmtQty(loc.manufacturing)}</span> mfg
            </span>
          )}
          {loc.inStock > 0 && (
            <span>
              · <span className="font-medium text-foreground">{fmtQty(loc.inStock)}</span> stock
            </span>
          )}
          {loc.atDealers > 0 && (
            <span className="text-indigo-500 dark:text-indigo-400">
              · {fmtQty(loc.atDealers)} at dealers
            </span>
          )}
        </span>
      )}
      {producedQty > 0 && (
        <span className="text-[11px] leading-tight text-blue-600 dark:text-blue-400">
          {fmtQty(producedQty)} built via work orders
        </span>
      )}
    </div>
  );
}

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
    cell: ({ row, table }) => (
      <Link
        href={`${metaBase(table.options.meta)}/${row.original.id}`}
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
    id: "tracking",
    header: "Tracking",
    cell: ({ row }) => {
      const it = row.original;
      if (it.hasSerialNo)
        return (
          <Badge variant="outline" className="border-violet-500/30 bg-violet-500/10 text-[10px] text-violet-700 dark:text-violet-400">
            Serial
          </Badge>
        );
      if (it.hasBatchNo)
        return (
          <Badge variant="outline" className="border-amber-500/30 bg-amber-500/10 text-[10px] text-amber-700 dark:text-amber-400">
            Batch
          </Badge>
        );
      return <span className="text-xs text-muted-foreground">None</span>;
    },
  },
  {
    accessorKey: "onHand",
    header: () => <span className="block text-right">In stock</span>,
    cell: ({ row }) => <StockCell item={row.original} />,
  },
  {
    accessorKey: "valuationRate",
    header: sortableHeader<ItemListItem>("valuationRate", "Rate"),
    // Secondary to the unit count — a per-unit valuation, muted so the on-hand
    // count reads as the headline (a large total value was flagged misleading).
    cell: ({ row }) => (
      <span className="text-xs tabular-nums text-muted-foreground">
        {fmtMoney(row.original.valuationRate)}
      </span>
    ),
  },
  {
    id: "actions",
    cell: ({ row, table }) => (
      <CellAction item={row.original} basePath={metaBase(table.options.meta)} />
    ),
  },
];
