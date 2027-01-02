"use client";

import Link from "next/link";
import type { ColumnDef } from "@tanstack/react-table";
import { Factory, Truck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { ItemThumb } from "@/components/item-art";
import { cn } from "@/lib/utils";
import { fmtMoney, fmtQty } from "@/lib/format";
import type { FinishedGoodRow } from "@/lib/services/finished-goods";

export const selectColumn: ColumnDef<FinishedGoodRow> = {
  id: "select",
  header: ({ table }) => (
    <Checkbox
      aria-label="Select all"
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

export const columns: ColumnDef<FinishedGoodRow>[] = [
  {
    accessorKey: "itemName",
    header: "Product",
    cell: ({ row }) => {
      const p = row.original;
      return (
        <Link
          href={`/manufacturing/finished-goods/${p.itemId}`}
          className="group flex items-center gap-3"
        >
          <ItemThumb imageUrl={p.imageUrl} name={p.itemName} className="size-9 rounded-md" />
          <span className="min-w-0">
            <span className="block truncate font-medium group-hover:text-primary">
              {p.itemName}
            </span>
            <span className="block font-mono text-xs text-muted-foreground">
              {p.itemCode}
              {p.variantOf && <span className="ml-1">· {p.variantOf}</span>}
            </span>
          </span>
        </Link>
      );
    },
  },
  {
    accessorKey: "onHand",
    header: () => <div className="text-right">In stock</div>,
    cell: ({ row }) => {
      const q = row.original.onHand;
      return (
        <div className="text-right">
          <span
            className={cn(
              "font-semibold tabular-nums",
              q > 0
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-amber-600 dark:text-amber-400",
            )}
          >
            {fmtQty(q)}
          </span>
          <span className="block text-[10px] text-muted-foreground">available</span>
        </div>
      );
    },
  },
  {
    accessorKey: "totalProduced",
    header: () => <div className="text-right">Built</div>,
    cell: ({ row }) => {
      const p = row.original;
      return (
        <div className="text-right tabular-nums">
          {p.totalProduced > 0 ? (
            <span>{fmtQty(p.totalProduced)}</span>
          ) : (
            <span className="text-xs text-muted-foreground">—</span>
          )}
        </div>
      );
    },
  },
  {
    accessorKey: "registered",
    header: () => <div className="text-right">Units</div>,
    cell: ({ row }) => (
      <div className="text-right tabular-nums text-muted-foreground" title="Registered as vehicle units (VINs)">
        {row.original.registered || <span className="text-muted-foreground">—</span>}
      </div>
    ),
  },
  {
    accessorKey: "workOrderCount",
    header: () => <div className="text-right">Work orders</div>,
    cell: ({ row }) => (
      <div className="text-right tabular-nums text-muted-foreground">
        {row.original.workOrderCount}
      </div>
    ),
  },
  {
    id: "byDepartment",
    header: "Built by",
    cell: ({ row }) => {
      const list = row.original.byDepartment;
      if (list.length === 0) return <span className="text-xs text-muted-foreground">—</span>;
      return (
        <div className="flex flex-wrap gap-1">
          {list.slice(0, 2).map((d) => (
            <span
              key={d.name}
              className="inline-flex items-center gap-1 rounded-full border bg-muted/40 px-2 py-0.5 text-xs"
              title={`${d.name} built ${fmtQty(d.qty)}`}
            >
              {d.name}
              <span className="tabular-nums text-muted-foreground">· {fmtQty(d.qty)}</span>
            </span>
          ))}
          {list.length > 2 && (
            <span className="inline-flex items-center rounded-full border px-2 py-0.5 text-xs text-muted-foreground">
              +{list.length - 2}
            </span>
          )}
        </div>
      );
    },
  },
  {
    accessorKey: "salesRate",
    header: () => <div className="text-right">Price</div>,
    cell: ({ row }) => (
      <div className="text-right tabular-nums">
        {row.original.salesRate > 0 ? (
          fmtMoney(row.original.salesRate)
        ) : (
          <span className="text-muted-foreground">—</span>
        )}
      </div>
    ),
  },
  {
    accessorKey: "builtValue",
    header: () => <div className="text-right">Built value</div>,
    cell: ({ row }) => (
      <div className="text-right tabular-nums">
        {row.original.builtValue > 0 ? (
          fmtMoney(row.original.builtValue)
        ) : (
          <span className="text-muted-foreground">—</span>
        )}
      </div>
    ),
  },
  {
    accessorKey: "rejected",
    header: () => <div className="text-right">Rejected</div>,
    cell: ({ row }) => (
      <div className="text-right tabular-nums">
        {row.original.rejected > 0 ? (
          <span className="text-rose-600 dark:text-rose-400">{fmtQty(row.original.rejected)}</span>
        ) : (
          <span className="text-muted-foreground">—</span>
        )}
      </div>
    ),
  },
  {
    id: "actions",
    cell: ({ row }) => (
      <div className="flex justify-end gap-1.5">
        <Button asChild size="sm" variant="outline">
          <Link href="/manufacturing/work-order/new">
            <Factory className="size-4" /> Build
          </Link>
        </Button>
        <Button asChild size="sm" variant="outline">
          <Link href={`/dms/vehicles/new?items=${row.original.itemId}`}>
            <Truck className="size-4" /> Allocate
          </Link>
        </Button>
      </div>
    ),
  },
];
