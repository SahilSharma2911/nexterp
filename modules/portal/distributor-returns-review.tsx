"use client";

import Link from "next/link";
import { useMemo } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { Badge } from "@/components/ui/badge";
import { SortHeader } from "@/components/data-table/sort-header";
import { ClientDataTable } from "@/components/data-table/client-data-table";
import { DistributorReturnActions } from "./distributor-return-actions";
import { fmtDateTime, fmtQty } from "@/lib/format";

export type DistributorReturnStage =
  | "AWAITING_YOU"
  | "ESCALATED"
  | "REPLACING_TO_DIST"
  | "AT_DISTRIBUTOR"
  | "REPLACING_TO_DEALER"
  | "COMPLETE"
  | "RESOLVED"
  | "DECLINED";

export type DistributorReturnRow = {
  id: string;
  name: string;
  stage: DistributorReturnStage;
  postingAt: string;
  dealerName: string | null;
  reason: string | null;
  writeOff: boolean;
  units: number;
  createdBy: string | null;
};

const STAGE_TONE: Record<string, string> = {
  AWAITING_YOU: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
  ESCALATED: "bg-indigo-500/15 text-indigo-600 dark:text-indigo-400",
  REPLACING_TO_DIST: "bg-indigo-500/15 text-indigo-600 dark:text-indigo-400",
  AT_DISTRIBUTOR: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
  REPLACING_TO_DEALER: "bg-indigo-500/15 text-indigo-600 dark:text-indigo-400",
  COMPLETE: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
  RESOLVED: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
  DECLINED: "bg-rose-500/15 text-rose-600 dark:text-rose-400",
};
const STAGE_LABEL: Record<string, string> = {
  AWAITING_YOU: "Awaiting your review",
  ESCALATED: "Escalated to Seeka",
  REPLACING_TO_DIST: "Replacement incoming to you",
  AT_DISTRIBUTOR: "Received — forward to dealer",
  REPLACING_TO_DEALER: "Replacement in transit to dealer",
  COMPLETE: "Replacement received",
  RESOLVED: "Resolved by Seeka",
  DECLINED: "Declined",
};

export function DistributorReturnsReview({ rows }: { rows: DistributorReturnRow[] }) {
  const columns = useMemo<ColumnDef<DistributorReturnRow>[]>(
    () => [
      {
        accessorKey: "name",
        header: ({ column }) => <SortHeader column={column} label="Reference" />,
        cell: ({ row }) => (
          <Link
            href={`/portal/requests/dealer-returns/${row.original.id}`}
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
        accessorKey: "reason",
        header: "Reason",
        cell: ({ row }) => (
          <span className="text-muted-foreground">{row.original.reason ?? "—"}</span>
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
        accessorKey: "stage",
        header: "Stage",
        cell: ({ row }) => (
          <Badge variant="secondary" className={STAGE_TONE[row.original.stage] ?? ""}>
            {STAGE_LABEL[row.original.stage] ?? row.original.stage}
          </Badge>
        ),
      },
      {
        accessorKey: "postingAt",
        header: ({ column }) => <SortHeader column={column} label="Date" />,
        cell: ({ row }) => (
          <span className="whitespace-nowrap text-muted-foreground">
            {fmtDateTime(row.original.postingAt)}
          </span>
        ),
      },
      {
        id: "action",
        header: () => <span className="sr-only">Action</span>,
        cell: ({ row }) => {
          const r = row.original;
          if (r.stage !== "AWAITING_YOU")
            return <span className="text-xs text-muted-foreground">—</span>;
          return (
            <DistributorReturnActions
              id={r.id}
              name={r.name}
              dealerName={r.dealerName}
            />
          );
        },
      },
    ],
    [],
  );

  return (
    <ClientDataTable
      columns={columns}
      data={rows}
      searchPlaceholder="Search dealer returns…"
      emptyMessage="None of your dealers have sent a return to you yet."
    />
  );
}
