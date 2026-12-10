"use client";

import { cn } from "@/lib/utils";

export type TileOption = { value: string; label: string; description?: string };

const COLS: Record<number, string> = {
  2: "sm:grid-cols-2",
  3: "sm:grid-cols-3",
  4: "sm:grid-cols-2 lg:grid-cols-4",
};

// Radio-style tile selector (label + optional description) for small, meaningful
// enum choices — mirrors the item-form Classification tiles. Use it instead of a
// dropdown when there are 2–4 options the user benefits from seeing described.
export function TileSelect({
  value,
  onChange,
  options,
  columns,
  clearable = false,
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  options: TileOption[];
  columns?: 2 | 3 | 4;
  clearable?: boolean;
  className?: string;
}) {
  const cols = COLS[columns ?? (options.length === 3 ? 3 : options.length >= 4 ? 4 : 2)];
  return (
    <div className={cn("grid gap-3", cols, className)}>
      {options.map((o) => {
        const checked = value === o.value;
        return (
          <button
            key={o.value}
            type="button"
            onClick={() => onChange(clearable && checked ? "" : o.value)}
            className={cn(
              "flex items-start gap-3 rounded-lg border p-3 text-left transition-colors",
              checked
                ? "border-primary bg-primary/5"
                : "bg-muted/60 dark:bg-input/30 hover:border-primary/40",
            )}
          >
            <span
              className={cn(
                "mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border",
                checked ? "border-primary" : "border-muted-foreground/40",
              )}
            >
              {checked && <span className="size-2 rounded-full bg-primary" />}
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-medium leading-none">{o.label}</span>
              {o.description && (
                <span className="mt-1 block text-xs text-muted-foreground">{o.description}</span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}
