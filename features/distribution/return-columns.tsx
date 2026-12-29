"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { ColumnDef } from "@tanstack/react-table";
import { Badge } from "@/components/ui/badge";
import { SortHeader } from "@/components/data-table/sort-header";
import { fmtMoney, fmtQty, fmtDateTime } from "@/lib/format";
import type { DealerReturnRow } from "@/lib/services/dealer-returns";

const STATUS_TONE: Record<string, string> = {
  Pending: "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
  Accepted: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
  Rejected: "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300",
};

// When accepted as a replace, show where the replacement is instead of a bare
// "Accepted" — so staff can see it's still in transit / with the distributor.
const REPLACEMENT_STAGE: Record<string, { label: string; tone: string }> = {
  REPLACING_TO_DIST: {
    label: "Replacing · to distributor",
    tone: "bg-indigo-100 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300",
  },
  AT_DISTRIBUTOR: {
    label: "Replacing · at distributor",
    tone: "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
  },
  REPLACING_TO_DEALER: {
    label: "Replacing · to dealer",
    tone: "bg-indigo-100 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300",
  },
  COMPLETE: {
    label: "Replacement received",
    tone: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
  },
};

export const returnColumns: ColumnDef<DealerReturnRow>[] = [
  {
    accessorKey: "name",
    header: ({ column }) => <SortHeader column={column} label="Ref" />,
    cell: ({ row }) => (
      <Link
        href={`/stock/item-requests/returns/${row.original.id}`}
        className="font-mono text-xs font-medium text-primary hover:underline"
      >
        {row.original.name}
      </Link>
    ),
  },
  {
    accessorKey: "dealerName",
    header: ({ column }) => <SortHeader column={column} label="Dealer" />,
    cell: ({ row }) => (
      <span className="font-medium">{row.original.dealerName ?? "—"}</span>
    ),
  },
  {
    accessorKey: "writeOff",
    header: "Disposition",
    cell: ({ row }) =>
      row.original.writeOff ? (
        <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-1.5 py-0.5 text-xs font-medium text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
          Scrap / write-off
        </span>
      ) : (
        <span className="inline-flex items-center gap-1.5 text-muted-foreground">
          <ArrowRight className="size-3.5" />
          {row.original.destination ?? "—"}
        </span>
      ),
  },
  {
    accessorKey: "reason",
    header: "Reason",
    cell: ({ row }) =>
      row.original.reason ? (
        <Badge variant="secondary">{row.original.reason}</Badge>
      ) : (
        "—"
      ),
  },
  {
    accessorKey: "units",
    header: ({ column }) => <SortHeader column={column} label="Units" />,
    cell: ({ row }) => (
      <span className="tabular-nums">{fmtQty(row.original.units)}</span>
    ),
  },
  {
    accessorKey: "totalValue",
    header: ({ column }) => <SortHeader column={column} label="Value" />,
    cell: ({ row }) => (
      <span className="tabular-nums">{fmtMoney(row.original.totalValue)}</span>
    ),
  },
  {
    accessorKey: "status",
    header: "Status",
    cell: ({ row }) => {
      const repl = row.original.replacementStage
        ? REPLACEMENT_STAGE[row.original.replacementStage]
        : null;
      if (repl)
        return (
          <Badge variant="secondary" className={repl.tone}>
            {repl.label}
          </Badge>
        );
      return (
        <Badge variant="secondary" className={STATUS_TONE[row.original.status] ?? ""}>
          {row.original.status}
        </Badge>
      );
    },
  },
  {
    id: "action",
    header: "",
    cell: ({ row }) =>
      row.original.status === "Pending" ? (
        <Link
          href={`/stock/item-requests/returns/${row.original.id}`}
          className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
        >
          Review <ArrowRight className="size-3.5" />
        </Link>
      ) : (
        <span className="text-xs text-muted-foreground">
          {fmtDateTime(row.original.postingAt)}
        </span>
      ),
  },
];
