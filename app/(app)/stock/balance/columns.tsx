"use client";

import { useState } from "react";
import Link from "next/link";
import type { ColumnDef } from "@tanstack/react-table";
import { ClientDataTable } from "@/components/data-table/client-data-table";
import { SortHeader } from "@/components/data-table/sort-header";
import { cn } from "@/lib/utils";
import { fmtQty, fmtRate, fmtMoney } from "@/lib/format";
import type { AgeBucket } from "@/lib/services/stock-reports";

export type StockBalanceRow = {
  id: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  uom: string;
  warehouseId: string;
  warehouse: string;
  warehouseClass: "dealer" | "manufacturing" | "stock";
  departmentName: string | null;
  actualQty: number;
  reservedQty: number;
  heldQty: number;
  availableQty: number;
  orderedQty: number;
  projectedQty: number;
  valuationRate: number;
  stockValue: number;
  ageDays: number | null;
  bucket: AgeBucket | null;
  lastReceiptAt: string | null;
};

const BUCKETS: AgeBucket[] = ["0–30", "31–90", "91–180", "180+"];

const BUCKET_STYLE: Record<AgeBucket, string> = {
  "0–30": "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
  "31–90": "bg-sky-500/15 text-sky-700 dark:text-sky-400",
  "91–180": "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  "180+": "bg-red-500/15 text-red-700 dark:text-red-400",
};

export const columns: ColumnDef<StockBalanceRow>[] = [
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
    accessorKey: "warehouse",
    header: ({ column }) => <SortHeader column={column} label="Warehouse" />,
    cell: ({ row }) => {
      const c = row.original.warehouseClass;
      return (
        <span>
          <Link
            href={`/stock/warehouses/${row.original.warehouseId}`}
            className="text-primary hover:underline"
          >
            {row.original.warehouse}
          </Link>
          <span
            className={
              "mt-0.5 block text-[11px] " +
              (c === "manufacturing"
                ? "text-blue-600 dark:text-blue-400"
                : c === "dealer"
                  ? "text-indigo-500 dark:text-indigo-400"
                  : "text-muted-foreground")
            }
          >
            {c === "manufacturing"
              ? `Manufacturing${row.original.departmentName ? ` · ${row.original.departmentName}` : ""}`
              : c === "dealer"
                ? "Dealer"
                : "Stock"}
          </span>
        </span>
      );
    },
  },
  {
    accessorKey: "actualQty",
    header: ({ column }) => <SortHeader column={column} label="Actual" />,
    cell: ({ row }) => (
      <span className="tabular-nums">
        {fmtQty(row.original.actualQty)} {row.original.uom}
      </span>
    ),
  },
  {
    accessorKey: "reservedQty",
    header: "Reserved",
    cell: ({ row }) => (
      <span className="tabular-nums text-muted-foreground">
        {row.original.reservedQty ? fmtQty(row.original.reservedQty) : "—"}
      </span>
    ),
  },
  {
    accessorKey: "heldQty",
    header: "Held",
    cell: ({ row }) => (
      <span className="tabular-nums text-muted-foreground">
        {row.original.heldQty ? fmtQty(row.original.heldQty) : "—"}
      </span>
    ),
  },
  {
    accessorKey: "availableQty",
    header: ({ column }) => <SortHeader column={column} label="Available" />,
    cell: ({ row }) => (
      <span
        className={
          row.original.availableQty <= 0
            ? "tabular-nums text-muted-foreground"
            : "font-medium tabular-nums"
        }
      >
        {fmtQty(row.original.availableQty)} {row.original.uom}
      </span>
    ),
  },
  {
    accessorKey: "orderedQty",
    header: "Ordered",
    cell: ({ row }) => (
      <span className="tabular-nums text-muted-foreground">
        {row.original.orderedQty ? fmtQty(row.original.orderedQty) : "—"}
      </span>
    ),
  },
  {
    accessorKey: "projectedQty",
    header: ({ column }) => <SortHeader column={column} label="Projected" />,
    cell: ({ row }) => (
      <span className="tabular-nums">{fmtQty(row.original.projectedQty)}</span>
    ),
  },
  {
    accessorKey: "valuationRate",
    header: "Val. Rate",
    cell: ({ row }) => (
      <span className="tabular-nums">{fmtRate(row.original.valuationRate)}</span>
    ),
  },
  {
    accessorKey: "ageDays",
    header: ({ column }) => <SortHeader column={column} label="Age" />,
    cell: ({ row }) =>
      row.original.ageDays == null ? (
        <span className="text-muted-foreground">—</span>
      ) : (
        <span className="tabular-nums">{row.original.ageDays}d</span>
      ),
  },
  {
    accessorKey: "bucket",
    header: "Age band",
    cell: ({ row }) =>
      row.original.bucket ? (
        <span
          className={cn(
            "inline-flex rounded px-2 py-0.5 text-xs font-medium",
            BUCKET_STYLE[row.original.bucket],
          )}
        >
          {row.original.bucket}
        </span>
      ) : (
        <span className="text-muted-foreground">—</span>
      ),
  },
  {
    accessorKey: "stockValue",
    header: ({ column }) => <SortHeader column={column} label="Stock Value" />,
    cell: ({ row }) => (
      <span className="font-medium tabular-nums">{fmtMoney(row.original.stockValue)}</span>
    ),
  },
];

export function StockBalanceTable({
  data,
  initialBucket = null,
}: {
  data: StockBalanceRow[];
  initialBucket?: AgeBucket | null;
}) {
  const [bucket, setBucket] = useState<AgeBucket | null>(initialBucket);

  const counts = BUCKETS.map((b) => ({
    bucket: b,
    count: data.filter((r) => r.bucket === b).length,
    value: data
      .filter((r) => r.bucket === b)
      .reduce((s, r) => s + r.stockValue, 0),
  }));

  const filtered = bucket ? data.filter((r) => r.bucket === bucket) : data;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setBucket(null)}
          className={cn(
            "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
            bucket === null
              ? "border-primary bg-primary/10 text-primary"
              : "hover:bg-muted",
          )}
        >
          All ({data.length})
        </button>
        {counts.map((c) => (
          <button
            key={c.bucket}
            type="button"
            onClick={() => setBucket(bucket === c.bucket ? null : c.bucket)}
            className={cn(
              "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
              bucket === c.bucket
                ? "border-primary bg-primary/10 text-primary"
                : "hover:bg-muted",
            )}
          >
            {c.bucket} days · {c.count} · {fmtMoney(c.value)}
          </button>
        ))}
      </div>
      <ClientDataTable
        columns={columns}
        data={filtered}
        searchPlaceholder="Search item or warehouse…"
        emptyMessage="No stock yet."
      />
    </div>
  );
}
