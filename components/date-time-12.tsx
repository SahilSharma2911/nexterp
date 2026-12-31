"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

// Date and time picked separately, time on a 12-hour clock (hour · minutes ·
// AM/PM). The value is the same local "YYYY-MM-DDTHH:mm" string a
// datetime-local input uses, so it drops in where one was ("" = not picked).

const HOURS = ["12", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11"];
const MINUTES = ["00", "05", "10", "15", "20", "25", "30", "35", "40", "45", "50", "55"];

function split(v: string) {
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})/.exec(v);
  if (!m) return { date: "", hour: "10", minute: "00", ampm: "AM" };
  const h24 = Number(m[2]);
  // Minutes not on the 5-minute grid (e.g. from an old value) round down to it.
  const minute = String(Math.floor(Number(m[3]) / 5) * 5).padStart(2, "0");
  return { date: m[1], hour: String(h24 % 12 || 12), minute, ampm: h24 < 12 ? "AM" : "PM" };
}

function join(p: { date: string; hour: string; minute: string; ampm: string }) {
  if (!p.date) return "";
  const h = (Number(p.hour) % 12) + (p.ampm === "PM" ? 12 : 0);
  return `${p.date}T${String(h).padStart(2, "0")}:${p.minute}`;
}

export function DateTime12({
  value,
  onChange,
  id,
  className,
  disabled,
}: {
  value: string;
  onChange: (v: string) => void;
  /** Goes on the date box, so a <Label htmlFor> points at it. */
  id?: string;
  className?: string;
  disabled?: boolean;
}) {
  // The time is kept while no date is picked yet, so it isn't lost.
  const [time, setTime] = useState(() => split(value));
  const parts = value ? split(value) : { ...time, date: "" };
  const set = (patch: Partial<typeof parts>) => {
    const next = { ...parts, ...patch };
    setTime(next);
    onChange(join(next));
  };
  const pick = (key: "hour" | "minute" | "ampm", options: string[], label: string, width: string) => (
    <Select value={parts[key]} onValueChange={(v) => set({ [key]: v })} disabled={disabled}>
      <SelectTrigger className={cn(width, "bg-card")} aria-label={label}><SelectValue /></SelectTrigger>
      <SelectContent>{options.map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}</SelectContent>
    </Select>
  );
  return (
    // The time (hour : minutes AM/PM) is one unit that never splits across lines.
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      <Input
        id={id}
        type="date"
        className="w-[9.5rem] min-w-0 bg-card"
        value={parts.date}
        disabled={disabled}
        onChange={(e) => set({ date: e.target.value })}
        aria-label="Date"
      />
      <div className="flex shrink-0 flex-nowrap items-center gap-1" role="group" aria-label="Time">
        {pick("hour", HOURS, "Hour", "w-[3.75rem] px-2.5")}
        <span className="text-muted-foreground">:</span>
        {pick("minute", MINUTES, "Minutes", "w-[3.75rem] px-2.5")}
        {pick("ampm", ["AM", "PM"], "AM or PM", "w-[4.25rem] px-2.5")}
      </div>
    </div>
  );
}
