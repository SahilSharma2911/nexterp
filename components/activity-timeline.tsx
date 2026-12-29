import { Circle } from "lucide-react";
import { fmtDateTime } from "@/lib/format";

export type ActivityItem = {
  id: string;
  // The action / stage name (bold line).
  title: string;
  at: string | null;
  // Optional muted meta line (e.g. "Metro EV · North Distributor").
  meta?: string | null;
  // Optional note, shown in a soft box under the meta.
  note?: string | null;
  // Node colour — defaults to a neutral grey. Pass a stage colour for status feeds.
  color?: string;
  // Optional icon drawn inside the node; falls back to a small dot.
  icon?: React.ElementType;
};

// The shared "Activity" timeline used across the platform for action/status
// feeds (vehicle lifecycle, allocations, requests, returns, …). Icon-dot nodes
// on a connecting rail, newest first by convention.
export function ActivityTimeline({
  items,
  emptyMessage = "No activity yet.",
}: {
  items: ActivityItem[];
  emptyMessage?: string;
}) {
  if (items.length === 0) {
    return (
      <p className="py-4 text-center text-sm text-muted-foreground">{emptyMessage}</p>
    );
  }
  return (
    <ol>
      {items.map((e, i) => {
        const c = e.color ?? "#64748b";
        const isLast = i === items.length - 1;
        const Icon = e.icon;
        return (
          <li key={e.id} className="relative flex gap-3 pb-4 last:pb-0">
            {!isLast && (
              <span className="absolute top-9 bottom-0 left-[15px] w-px bg-border" />
            )}
            <span
              className="relative z-10 flex size-8 shrink-0 items-center justify-center rounded-full ring-4 ring-background"
              style={{ backgroundColor: `${c}22`, color: c }}
            >
              {Icon ? (
                <Icon className="size-4" />
              ) : (
                <Circle className="size-2.5 fill-current" />
              )}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium leading-tight">{e.title}</p>
              <p className="text-xs text-muted-foreground">
                {fmtDateTime(e.at)}
                {e.meta ? ` · ${e.meta}` : ""}
              </p>
              {e.note && (
                <p className="mt-1 rounded-md bg-muted/50 px-2.5 py-1.5 text-xs text-muted-foreground">
                  {e.note}
                </p>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
