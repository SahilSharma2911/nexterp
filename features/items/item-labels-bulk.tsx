"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, LayoutGrid, List, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Barcode } from "@/components/barcode";
import { cn } from "@/lib/utils";
import { useItemLabels } from "./queries";

type CopiesMode = "one" | "onHand" | "custom";

type LabelRow = { key: string; title: string; subtitle: string; code: string; footer?: string };

const MAX_LABELS = 2000;

// Bulk barcode printing for the item list. Every item prints its master
// barcode; serialised items can also print one barcode per physical unit so
// each piece is tracked by its own code.
export function ItemLabelsBulk({
  ids,
  basePath = "/stock/items",
  backLabel = "Back to items",
}: {
  ids: string[];
  basePath?: string;
  backLabel?: string;
}) {
  const { data: items = [], isLoading } = useItemLabels(ids);
  const [layout, setLayout] = useState<"list" | "grid">("list");
  const [mode, setMode] = useState<CopiesMode>("one");
  const [custom, setCustom] = useState(1);
  const [withUnits, setWithUnits] = useState(true);

  const labels = useMemo(() => {
    const out: LabelRow[] = [];
    for (const it of items) {
      const copies =
        mode === "one" ? 1 : mode === "onHand" ? Math.ceil(Math.max(0, it.onHand)) : Math.max(1, custom || 1);
      for (let i = 0; i < copies; i++)
        out.push({
          key: `${it.id}-${i}`,
          title: it.itemName,
          subtitle: it.itemCode,
          code: it.code,
          footer: `${it.onHand.toLocaleString("en-IN")} ${it.stockUom} in stock`,
        });
      if (withUnits)
        for (const u of it.units)
          out.push({
            key: `${it.id}-${u.serialNo}`,
            title: it.itemName,
            subtitle: `Unit ${u.serialNo}`,
            code: u.code,
            footer: it.itemCode,
          });
    }
    return out;
  }, [items, mode, custom, withUnits]);

  const unitCount = items.reduce((s, i) => s + i.units.length, 0);
  const shown = labels.slice(0, MAX_LABELS);

  if (isLoading) return <Skeleton className="h-64 w-full rounded-xl" />;

  return (
    <div className="space-y-4">
      <div className="no-print flex flex-wrap items-end justify-between gap-3 rounded-xl border bg-card p-4">
        <div className="flex flex-wrap items-end gap-4">
          <div className="space-y-1.5">
            <Label className="text-xs">Labels per item</Label>
            <Select value={mode} onValueChange={(v) => setMode(v as CopiesMode)}>
              <SelectTrigger className="w-[190px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="one">One per item</SelectItem>
                <SelectItem value="onHand">One per unit in stock</SelectItem>
                <SelectItem value="custom">Fixed number…</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {mode === "custom" && (
            <div className="space-y-1.5">
              <Label htmlFor="copies" className="text-xs">
                Copies
              </Label>
              <Input
                id="copies"
                type="number"
                min={1}
                max={500}
                value={custom}
                onChange={(e) => setCustom(Number(e.target.value))}
                className="w-20"
              />
            </div>
          )}
          {unitCount > 0 && (
            <label className="flex items-center gap-2 pb-2 text-sm">
              <Checkbox checked={withUnits} onCheckedChange={(v) => setWithUnits(!!v)} />
              Also print {unitCount} unit (serial) barcode{unitCount === 1 ? "" : "s"}
            </label>
          )}
        </div>
        <div className="flex items-center gap-2">
          <div className="flex rounded-lg border p-0.5">
            <Button
              size="sm"
              variant={layout === "list" ? "secondary" : "ghost"}
              onClick={() => setLayout("list")}
            >
              <List className="size-4" />
              List
            </Button>
            <Button
              size="sm"
              variant={layout === "grid" ? "secondary" : "ghost"}
              onClick={() => setLayout("grid")}
            >
              <LayoutGrid className="size-4" />
              Sheet
            </Button>
          </div>
          <Button size="sm" onClick={() => window.print()} disabled={!shown.length}>
            <Printer className="size-4" />
            Print {shown.length}
          </Button>
        </div>
      </div>

      <div className="no-print flex items-center justify-between text-sm text-muted-foreground">
        <span>
          {items.length} item{items.length === 1 ? "" : "s"} · {labels.length} label
          {labels.length === 1 ? "" : "s"}
          {labels.length > MAX_LABELS && ` (first ${MAX_LABELS} shown — print in smaller batches)`}
        </span>
        <Button asChild variant="outline" size="sm">
          <Link href={basePath}>
            <ArrowLeft className="size-4" />
            {backLabel}
          </Link>
        </Button>
      </div>

      {shown.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Nothing to print{mode === "onHand" ? " — the selected items have no stock on hand" : ""}.
        </p>
      ) : layout === "list" ? (
        <div className="divide-y rounded-xl border bg-card">
          {shown.map((l, i) => (
            <div
              key={l.key}
              className="flex break-inside-avoid items-center gap-4 px-4 py-2"
            >
              <span className="w-8 text-xs text-muted-foreground tabular-nums">{i + 1}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{l.title}</p>
                <p className="font-mono text-xs text-muted-foreground">{l.subtitle}</p>
                {l.footer && <p className="text-[11px] text-muted-foreground">{l.footer}</p>}
              </div>
              <Barcode value={l.code} height={40} />
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
          {shown.map((l) => (
            <div
              key={l.key}
              className={cn(
                "flex break-inside-avoid flex-col items-center gap-1 rounded-lg border p-3 text-center",
              )}
            >
              <p className="w-full truncate text-xs leading-tight font-medium">{l.title}</p>
              <p className="font-mono text-[11px] text-muted-foreground">{l.subtitle}</p>
              <Barcode value={l.code} height={44} />
              {l.footer && <p className="text-[11px] text-muted-foreground">{l.footer}</p>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
