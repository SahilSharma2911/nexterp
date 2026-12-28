"use client";

import Link from "next/link";
import type { ColumnDef } from "@tanstack/react-table";
import { AlertTriangle, ClipboardList, PackageCheck, Timer } from "lucide-react";
import { parseAsString, useQueryState } from "nuqs";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ClientDataTable } from "@/components/data-table/client-data-table";
import { SortHeader } from "@/components/data-table/sort-header";
import { cn } from "@/lib/utils";
import { useItemRequestAnalytics, useItemRequests } from "./queries";
import type { ItemRequestListItem } from "./schema";
import {
  CHANNELS,
  CHANNEL_LABELS,
  PRIORITY_LABELS,
  STATUS_LABELS,
  USAGE_SHORT,
  type ItemRequestPriority,
  type ItemRequestStatus,
  type ItemRequestUsage,
} from "./schema";

const n = (v: number) => v.toLocaleString("en-IN", { maximumFractionDigits: 2 });

export const PRIORITY_CLASS: Record<ItemRequestPriority, string> = {
  URGENT: "border-rose-300 bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300",
  HIGH: "border-orange-300 bg-orange-50 text-orange-700 dark:bg-orange-500/10 dark:text-orange-300",
  NORMAL: "border-border text-foreground",
  LOW: "border-border text-muted-foreground",
};

export const USAGE_CLASS: Record<ItemRequestUsage, string> = {
  FOR_SALE: "bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-300",
  WARRANTY_SERVICE: "bg-violet-50 text-violet-700 dark:bg-violet-500/10 dark:text-violet-300",
  REJECT: "bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300",
};

export const STATUS_CLASS: Record<ItemRequestStatus, string> = {
  PENDING: "bg-amber-50 text-amber-700 border-amber-300 dark:bg-amber-500/10 dark:text-amber-300",
  APPROVED: "bg-blue-50 text-blue-700 border-blue-300 dark:bg-blue-500/10 dark:text-blue-300",
  PARTIALLY_APPROVED: "bg-violet-50 text-violet-700 border-violet-300 dark:bg-violet-500/10 dark:text-violet-300",
  REJECTED: "bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-500/10 dark:text-rose-300",
  FULFILLED: "bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-500/10 dark:text-emerald-300",
  CANCELLED: "text-muted-foreground",
};

const requestColumns: ColumnDef<ItemRequestListItem>[] = [
  {
    accessorKey: "name",
    header: ({ column }) => <SortHeader column={column} label="Request" />,
    cell: ({ row }) => {
      const r = row.original;
      return (
        <div>
          <Link
            href={`/stock/item-requests/${r.id}`}
            className="font-mono text-xs font-medium text-primary hover:underline"
          >
            {r.name}
          </Link>
          <p className="text-xs text-muted-foreground">
            {r.lineCount} item{r.lineCount === 1 ? "" : "s"} · from {r.sourceWarehouse}
          </p>
        </div>
      );
    },
  },
  {
    accessorKey: "priority",
    header: "Priority",
    cell: ({ row }) => (
      <Badge variant="outline" className={PRIORITY_CLASS[row.original.priority]}>
        {PRIORITY_LABELS[row.original.priority]}
      </Badge>
    ),
  },
  {
    accessorKey: "party",
    header: "Channel · party",
    cell: ({ row }) => {
      const r = row.original;
      return (
        <div>
          <p className="flex items-center gap-1.5 text-sm">
            {CHANNEL_LABELS[r.channel]}
            {r.usage && (
              <span className={cn("rounded px-1.5 py-0.5 text-[10px] font-medium", USAGE_CLASS[r.usage])}>
                {USAGE_SHORT[r.usage]}
              </span>
            )}
          </p>
          {r.party && <p className="text-xs text-muted-foreground">{r.party}</p>}
        </div>
      );
    },
  },
  {
    accessorKey: "requiredBy",
    header: ({ column }) => <SortHeader column={column} label="Required by" />,
    cell: ({ row }) => {
      const r = row.original;
      const overdue =
        r.requiredBy &&
        new Date(r.requiredBy) < new Date() &&
        ["PENDING", "APPROVED", "PARTIALLY_APPROVED"].includes(r.status);
      return (
        <span className={cn("whitespace-nowrap text-sm", overdue && "font-semibold text-rose-600")}>
          {r.requiredBy ? new Date(r.requiredBy).toLocaleDateString("en-IN") : "—"}
        </span>
      );
    },
  },
  {
    accessorKey: "requestedQty",
    header: ({ column }) => <SortHeader column={column} label="Requested" />,
    cell: ({ row }) => <span className="tabular-nums">{n(row.original.requestedQty)}</span>,
  },
  {
    accessorKey: "approvedQty",
    header: "Approved",
    cell: ({ row }) => <span className="tabular-nums">{n(row.original.approvedQty)}</span>,
  },
  {
    accessorKey: "status",
    header: "Status",
    cell: ({ row }) => (
      <Badge variant="outline" className={STATUS_CLASS[row.original.status]}>
        {STATUS_LABELS[row.original.status]}
      </Badge>
    ),
  },
];

function ChannelBreakdown() {
  const { data } = useItemRequestAnalytics();
  const rows = data?.byChannel ?? [];
  return (
    <Card className="gap-3">
      <CardHeader>
        <CardTitle className="text-sm">Requests and allotment by channel</CardTitle>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            No requests yet. Manufacturing, dealers / distributors and independent
            customers raise item requests here; stock is allotted from the queue.
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {rows.map((c) => {
              const pct = c.requested ? Math.round((c.allotted / c.requested) * 100) : 0;
              return (
                <div key={c.channel} className="rounded-lg border p-3">
                  <p className="text-sm font-semibold">{CHANNEL_LABELS[c.channel]}</p>
                  <p className="text-xs text-muted-foreground">
                    {c.requests} request{c.requests === 1 ? "" : "s"}
                  </p>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
                    <span className="block h-full bg-primary" style={{ width: `${pct}%` }} />
                  </div>
                  <p className="mt-1.5 text-xs tabular-nums">
                    Allotted <b>{n(c.allotted)}</b> of {n(c.requested)} ({pct}%) · fulfilled{" "}
                    {n(c.fulfilled)}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function ItemRequestsView() {
  const { data: a, isLoading: aLoading } = useItemRequestAnalytics();
  const [status, setStatus] = useQueryState("status", parseAsString.withDefault("OPEN"));
  const [channel, setChannel] = useQueryState("channel", parseAsString.withDefault(""));
  const { data: rows = [], isLoading } = useItemRequests({
    status: status === "ALL" ? undefined : status,
    channel: channel || undefined,
  });

  const cards: StatItem[] | undefined = a && [
    {
      label: "Pending approval",
      value: a.pending,
      icon: ClipboardList,
      tone: a.pending ? "warning" : "positive",
      href: "/stock/item-requests?status=PENDING",
      sub: "waiting for a decision",
    },
    {
      label: "Urgent / high priority",
      value: a.urgentPending,
      icon: AlertTriangle,
      tone: a.urgentPending ? "negative" : "positive",
      href: "/stock/item-requests?status=PENDING",
      sub: "pending, top of the queue",
    },
    {
      label: "Approved, to dispatch",
      value: a.awaitingFulfilment,
      icon: PackageCheck,
      href: "/stock/item-requests?status=APPROVED",
      sub: "stock reserved, not yet moved",
    },
    {
      label: "Shortage",
      value: n(a.shortageQty),
      icon: Timer,
      tone: a.shortageQty ? "warning" : "positive",
      href: "/stock/low-stock",
      sub: "approved short of requested — buy / produce",
    },
  ];

  return (
    <div className="space-y-4">
      <StatCards items={cards} loading={aLoading} />
      <ChannelBreakdown />

      {isLoading ? (
        <Skeleton className="h-64 w-full" />
      ) : (
        <ClientDataTable
          columns={requestColumns}
          data={rows}
          searchPlaceholder="Search request, dealer, customer…"
          emptyMessage="No requests here."
          toolbar={
            <>
              <Select value={status} onValueChange={(v) => setStatus(v)}>
                <SelectTrigger className="w-[180px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="OPEN">Open (queue)</SelectItem>
                  <SelectItem value="ALL">All statuses</SelectItem>
                  {(Object.keys(STATUS_LABELS) as ItemRequestStatus[]).map((s) => (
                    <SelectItem key={s} value={s}>
                      {STATUS_LABELS[s]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select
                value={channel || "all"}
                onValueChange={(v) => setChannel(v === "all" ? null : v)}
              >
                <SelectTrigger className="w-[180px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All channels</SelectItem>
                  {CHANNELS.map((c) => (
                    <SelectItem key={c} value={c}>
                      {CHANNEL_LABELS[c]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </>
          }
        />
      )}
    </div>
  );
}
