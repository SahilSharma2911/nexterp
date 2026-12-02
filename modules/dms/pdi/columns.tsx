"use client";

import { cn } from "@/lib/utils";
import { PDI_STATUS_LABELS, type PdiStatus } from "./schema";

const statusStyle: Record<PdiStatus, string> = {
  SCHEDULED: "bg-sky-500/15 text-sky-600 dark:text-sky-400",
  IN_PROGRESS: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
  PASSED: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
  FAILED: "bg-red-500/15 text-red-600 dark:text-red-400",
  SIGNED_OFF: "bg-emerald-600/15 text-emerald-700 dark:text-emerald-400",
  CANCELLED: "bg-muted text-muted-foreground",
};

export function PdiStatusBadge({ status }: { status: PdiStatus }) {
  return (
    <span
      className={cn(
        "inline-flex rounded px-2 py-0.5 text-xs font-medium",
        statusStyle[status],
      )}
    >
      {PDI_STATUS_LABELS[status]}
    </span>
  );
}
