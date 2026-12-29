"use client";

import Link from "next/link";
import type { ColumnDef } from "@tanstack/react-table";
import { Badge } from "@/components/ui/badge";
import { SortHeader } from "@/components/data-table/sort-header";
import { fmtDateTime, fmtQty } from "@/lib/format";

type ReplacementStage =
  | "REPLACING_TO_DIST"
  | "AT_DISTRIBUTOR"
  | "REPLACING_TO_DEALER"
  | "COMPLETE"
  | "RESOLVED"
  | "DECLINED"
  | "AWAITING_YOU"
  | "ESCALATED";

export type PortalReturnRow = {
  id: string;
  name: string;
  status: string; // Pending / Accepted / Rejected
  reason: string;
  writeOff: boolean;
  units: number;
  reviewer: "Seeka" | "Distributor";
  replacementStage: ReplacementStage | null;
  at: string;
};

const TONE: Record<string, string> = {
  Pending: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
  Accepted: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
  Rejected: "bg-rose-500/15 text-rose-600 dark:text-rose-400",
};
const LABEL: Record<string, string> = { Pending: "Awaiting review" };

// Dealer-facing replacement status (before forwarding it's "being arranged").
const REPL: Record<string, { label: string; tone: string }> = {
  REPLACING_TO_DIST: {
    label: "Replacement coming",
    tone: "bg-indigo-500/15 text-indigo-600 dark:text-indigo-400",
  },
  AT_DISTRIBUTOR: {
    label: "Replacement coming",
    tone: "bg-indigo-500/15 text-indigo-600 dark:text-indigo-400",
  },
  REPLACING_TO_DEALER: {
    label: "Replacement in transit",
    tone: "bg-indigo-500/15 text-indigo-600 dark:text-indigo-400",
  },
  COMPLETE: {
    label: "Replacement received",
    tone: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
  },
};

export const portalReturnColumns: ColumnDef<PortalReturnRow>[] = [
  {
    accessorKey: "name",
    header: ({ column }) => <SortHeader column={column} label="Reference" />,
    cell: ({ row }) => (
      <Link
        href={`/portal/requests/returns/${row.original.id}`}
        className="font-mono text-xs font-medium text-primary hover:underline"
      >
        {row.original.name}
      </Link>
    ),
  },
  {
    accessorKey: "reason",
    header: "Reason",
    cell: ({ row }) => (
      <span className="text-muted-foreground">{row.original.reason}</span>
    ),
  },
  {
    id: "outcome",
    header: "Outcome",
    cell: ({ row }) => (
      <span className="text-muted-foreground">
        {row.original.writeOff ? "Scrap / replace" : "Restock"}
      </span>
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
    accessorKey: "reviewer",
    header: "With",
    cell: ({ row }) => (
      <span className="text-muted-foreground">{row.original.reviewer}</span>
    ),
  },
  {
    accessorKey: "status",
    header: "Status",
    cell: ({ row }) => {
      const repl = row.original.replacementStage
        ? REPL[row.original.replacementStage]
        : null;
      if (repl)
        return (
          <Badge variant="secondary" className={repl.tone}>
            {repl.label}
          </Badge>
        );
      return (
        <Badge variant="secondary" className={TONE[row.original.status] ?? ""}>
          {LABEL[row.original.status] ?? row.original.status}
        </Badge>
      );
    },
  },
  {
    accessorKey: "at",
    header: ({ column }) => <SortHeader column={column} label="Date" />,
    cell: ({ row }) => (
      <span className="whitespace-nowrap text-muted-foreground">
        {fmtDateTime(row.original.at)}
      </span>
    ),
  },
];
