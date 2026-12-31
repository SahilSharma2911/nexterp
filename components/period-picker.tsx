"use client";

import { useState } from "react";
import { Popover as PopoverPrimitive } from "radix-ui";
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

// A calendar-style picker for a day, a month or a year. The value is
// "YYYY-MM-DD" (a day), "YYYY-MM" (a month), "YYYY" (a year) or "" (any time).

type Mode = "day" | "month" | "year";
const SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEK = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
const pad = (n: number) => String(n).padStart(2, "0");

function parse(v: string) {
  const m = /^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?$/.exec(v);
  if (!m) return null;
  return { y: Number(m[1]), m: m[2] ? Number(m[2]) - 1 : null, d: m[3] ? Number(m[3]) : null };
}

/** How a picked period reads on the button: "5 Jan 2027", "January 2027", "2027". */
export function periodLabel(v: string, empty = "Any time") {
  const p = parse(v);
  if (!p) return empty;
  if (p.d !== null && p.m !== null) return `${p.d} ${SHORT[p.m]} ${p.y}`;
  if (p.m !== null) return `${LONG[p.m]} ${p.y}`;
  return String(p.y);
}

export function PeriodPicker({
  value, onChange, placeholder = "Any time", className, modes = ["day", "month", "year"],
}: {
  value: string;
  onChange: (v: string) => void;
  /** Shown when nothing is picked, and on the button that clears it. */
  placeholder?: string;
  className?: string;
  /** Which of Date / Month / Year can be picked (e.g. ["month"] for monthly targets). */
  modes?: Mode[];
}) {
  const now = new Date();
  const p = parse(value);
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<Mode>("day");
  const [y, setY] = useState(now.getFullYear());
  const [m, setM] = useState(now.getMonth());

  // Open on what's picked (or today), in the matching mode.
  function onOpen(o: boolean) {
    setOpen(o);
    if (!o) return;
    setY(p?.y ?? now.getFullYear());
    setM(p?.m ?? now.getMonth());
    const want: Mode = !p ? "day" : p.d !== null ? "day" : p.m !== null ? "month" : "year";
    setMode(modes.includes(want) ? want : modes[0]);
  }
  const done = (v: string) => { onChange(v); setOpen(false); };

  // Day grid: Monday-first weeks of the shown month.
  const first = (new Date(y, m, 1).getDay() + 6) % 7;
  const days = new Date(y, m + 1, 0).getDate();
  const cells = [...Array.from({ length: first }, () => 0), ...Array.from({ length: days }, (_, i) => i + 1)];
  const yearStart = Math.floor(y / 12) * 12;

  function step(dir: 1 | -1) {
    if (mode === "year") return setY(y + 12 * dir);
    if (mode === "month") return setY(y + dir);
    const next = m + dir;
    if (next < 0) { setM(11); setY(y - 1); } else if (next > 11) { setM(0); setY(y + 1); } else setM(next);
  }
  const title = mode === "day" ? `${LONG[m]} ${y}` : mode === "month" ? String(y) : `${yearStart} – ${yearStart + 11}`;
  const todayValue =
    mode === "day" ? `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
    : mode === "month" ? `${now.getFullYear()}-${pad(now.getMonth() + 1)}`
    : String(now.getFullYear());

  const cell = (on: boolean, isNow: boolean) =>
    cn(
      "h-9 rounded-lg text-sm transition-colors",
      on ? "bg-primary font-medium text-primary-foreground" : "hover:bg-accent",
      !on && isNow && "ring-1 ring-primary/40",
    );

  return (
    <PopoverPrimitive.Root open={open} onOpenChange={onOpen}>
      <PopoverPrimitive.Trigger asChild>
        <button
          type="button"
          aria-label="Date, month or year"
          className={cn("flex h-9 items-center gap-2 rounded-lg border border-input bg-card px-3 text-sm whitespace-nowrap transition-colors hover:bg-accent", className)}
        >
          <CalendarDays className="size-4 text-muted-foreground" />
          <span className={p ? "" : "text-muted-foreground"}>{periodLabel(value, placeholder)}</span>
          <ChevronDown className="size-4 text-muted-foreground" />
        </button>
      </PopoverPrimitive.Trigger>
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content
          align="start"
          sideOffset={4}
          className="z-50 w-72 rounded-xl border bg-popover p-3 text-popover-foreground shadow-md data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0"
        >
          {modes.length > 1 && <div className="mb-3 grid grid-cols-3 rounded-lg border p-0.5 text-sm">
            {modes.map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setMode(k)}
                aria-pressed={mode === k}
                className={cn("h-7 rounded-md transition-colors", mode === k ? "bg-secondary font-medium" : "text-muted-foreground hover:text-foreground")}
              >
                {k === "day" ? "Date" : k === "month" ? "Month" : "Year"}
              </button>
            ))}
          </div>}
          <div className="mb-2 flex items-center justify-between">
            <Button size="icon" variant="ghost" className="size-8" aria-label="Previous" onClick={() => step(-1)}><ChevronLeft className="size-4" /></Button>
            {/* Clicking the title zooms out: days → months → years. */}
            <button
              type="button"
              className="rounded-md px-2 py-1 text-sm font-semibold tabular-nums hover:bg-accent"
              onClick={() => { const out: Mode = mode === "day" ? "month" : "year"; if (modes.includes(out)) setMode(out); }}
            >
              {title}
            </button>
            <Button size="icon" variant="ghost" className="size-8" aria-label="Next" onClick={() => step(1)}><ChevronRight className="size-4" /></Button>
          </div>

          {mode === "day" && (
            <div className="grid grid-cols-7 gap-1 text-center">
              {WEEK.map((w) => <span key={w} className="pb-1 text-[11px] font-medium text-muted-foreground">{w}</span>)}
              {cells.map((d, i) =>
                d === 0 ? <span key={`e${i}`} /> : (
                  <button
                    key={d}
                    type="button"
                    onClick={() => done(`${y}-${pad(m + 1)}-${pad(d)}`)}
                    className={cell(p?.y === y && p?.m === m && p?.d === d, now.getFullYear() === y && now.getMonth() === m && now.getDate() === d)}
                  >
                    {d}
                  </button>
                ),
              )}
            </div>
          )}
          {mode === "month" && (
            <div className="grid grid-cols-3 gap-1.5">
              {SHORT.map((label, i) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => done(`${y}-${pad(i + 1)}`)}
                  className={cell(p?.y === y && p?.m === i && p?.d === null, now.getFullYear() === y && now.getMonth() === i)}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
          {mode === "year" && (
            <div className="grid grid-cols-3 gap-1.5">
              {Array.from({ length: 12 }, (_, i) => yearStart + i).map((yr) => (
                <button
                  key={yr}
                  type="button"
                  onClick={() => done(String(yr))}
                  className={cell(p?.y === yr && p?.m === null, now.getFullYear() === yr)}
                >
                  {yr}
                </button>
              ))}
            </div>
          )}

          <div className="mt-3 flex justify-between border-t pt-2">
            <Button size="sm" variant="ghost" onClick={() => done("")}>{placeholder}</Button>
            <Button size="sm" variant="ghost" onClick={() => done(todayValue)}>
              {mode === "day" ? "Today" : mode === "month" ? "This month" : "This year"}
            </Button>
          </div>
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}
