"use client";

import { cn } from "@/lib/utils";

export type PeriodOption = { value: string; label: string };

/** Segmented period switch ("30 days · 90 days · 12 months · All"). Scrolls sideways on a phone instead of wrapping. */
export function PeriodTabs({
  value,
  onChange,
  options,
  className,
  label = "Period",
}: {
  value: string;
  onChange: (v: string) => void;
  options: PeriodOption[];
  className?: string;
  label?: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn("inline-flex max-w-full shrink-0 items-center gap-0.5 overflow-x-auto rounded-lg border bg-muted/50 p-0.5 [scrollbar-width:none]", className)}
    >
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.value)}
            className={cn(
              "h-[26px] shrink-0 rounded-md px-2.5 text-xs font-medium whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
              on ? "bg-card text-foreground shadow-xs ring-1 ring-border" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** YYYY-MM-DD of today minus `days - 1` (so "7 days" includes today), in the viewer's time zone. */
export function daysAgoIso(days: number) {
  const d = new Date();
  d.setDate(d.getDate() - (days - 1));
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
