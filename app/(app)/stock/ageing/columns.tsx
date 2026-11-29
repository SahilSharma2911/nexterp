"use client";

import Link from "next/link";
import type { ColumnDef } from "@tanstack/react-table";
import { ClientDataTable } from "@/components/data-table/client-data-table";
import { SortHeader } from "@/components/data-table/sort-header";
import { cn } from "@/lib/utils";
import { fmtQty, fmtMoney } from "@/lib/format";
import type { AgeBucket, AgeingRow } from "@/lib/services/stock-reports";

const BUCKET_STYLE: Record<AgeBucket, string> = {
  "0–30": "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
  "31–90": "bg-sky-500/15 text-sky-600 dark:text-sky-400",
  "91–180": "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  "180+": "bg-red-500/15 text-red-600 dark:text-red-400",
};

function BucketBadge({ bucket }: { bucket: AgeBucket }) {
  return (
    <span
      className={cn(
        "inline-flex rounded px-2 py-0.5 text-xs font-medium",
        BUCKET_STYLE[bucket],
      )}
    >
      {bucket} days
    </span>
  );
}

function fmtDate(v: string | null) {
  if (!v) return "—";
  return new Date(v).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export const columns: ColumnDef<AgeingRow>[] = [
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
      <span className="tabular-nums">{fmtMoney(row.original.stockValue)}</span>
    ),
  },
  {
    accessorKey: "lastReceiptAt",
    header: "Last receipt",
    cell: ({ row }) => (
      <span className="tabular-nums text-muted-foreground">
        {fmtDate(row.original.lastReceiptAt)}
      </span>
    ),
  },
  {
    accessorKey: "ageDays",
    header: ({ column }) => <SortHeader column={column} label="Age" />,
    cell: ({ row }) => (
      <span className="tabular-nums">{row.original.ageDays}d</span>
    ),
  },
  {
    accessorKey: "bucket",
    header: "Bucket",
    cell: ({ row }) => <BucketBadge bucket={row.original.bucket} />,
  },
];

export function AgeingTable({ data }: { data: AgeingRow[] }) {
  return (
    <ClientDataTable
      columns={columns}
      data={data}
      searchPlaceholder="Search item or warehouse…"
      emptyMessage="No stock on hand."
    />
  );
}
