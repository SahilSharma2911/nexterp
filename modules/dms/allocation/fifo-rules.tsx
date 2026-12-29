"use client";

import { useMemo, useState } from "react";
import {
  Settings2,
  ListOrdered,
  Palette,
  Award,
  MapPin,
  Shapes,
  ChevronUp,
  ChevronDown,
  CalendarClock,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAllocationRule, useUpdateRule } from "./queries";
import {
  ALLOCATION_STRATEGIES,
  DEALER_TIERS,
  DEALER_TIER_LABELS,
  RULE_DIMENSIONS,
  RULE_DIMENSION_LABELS,
  STRATEGY_INFO,
  type AllocationRule,
  type AllocationStrategy,
  type DealerTier,
  type RuleDimension,
} from "./schema";

// Merge a saved order with any available options not yet in it (appended).
function mergeOrder(saved: string[], options: string[]): string[] {
  const seen = new Set(saved);
  return [...saved, ...options.filter((o) => !seen.has(o))];
}

function move<T>(arr: T[], i: number, dir: -1 | 1): T[] {
  const j = i + dir;
  if (j < 0 || j >= arr.length) return arr;
  const next = [...arr];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}

// ── Read panel ──────────────────────────────────────────────────────────────
function RuleRow({
  icon: Icon,
  title,
  value,
}: {
  icon: React.ElementType;
  title: string;
  value: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-3 border-b px-1 py-2.5 last:border-0">
      <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted">
        <Icon className="size-4 text-muted-foreground" />
      </span>
      <div className="min-w-0">
        <p className="text-xs font-medium text-muted-foreground">{title}</p>
        <p className="text-sm font-medium">{value}</p>
      </div>
    </div>
  );
}

const ARROW = " › "; // ›
function chain(parts: string[], empty = "Not set") {
  return parts.length ? parts.join(ARROW) : <span className="text-muted-foreground">{empty}</span>;
}

export function FifoRulesCard({ canWrite }: { canWrite: boolean }) {
  const { data, isLoading } = useAllocationRule();
  const [open, setOpen] = useState(false);

  const regionName = useMemo(() => {
    const m = new Map((data?.regionOptions ?? []).map((r) => [r.id, r.name]));
    return (id: string) => m.get(id) ?? id;
  }, [data?.regionOptions]);

  return (
    <Card className="h-fit">
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <CardTitle className="flex items-center gap-2">
          <Settings2 className="size-4 text-muted-foreground" />
          FIFO rules configuration
        </CardTitle>
        {canWrite && data && (
          <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
            Manage rules
          </Button>
        )}
      </CardHeader>
      <CardContent className="pt-0">
        {isLoading || !data ? (
          Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="my-2 h-10 w-full" />
          ))
        ) : (
          <>
            <RuleRow
              icon={CalendarClock}
              title="Allocation method"
              value={STRATEGY_INFO[data.strategy].label}
            />
            <RuleRow
              icon={ListOrdered}
              title="Rule priority"
              value={chain(data.rulePriority.map((d) => RULE_DIMENSION_LABELS[d]))}
            />
            <RuleRow
              icon={MapPin}
              title="Region priority"
              value={chain(data.regionPriority.map(regionName), "No region tie-break")}
            />
            <RuleRow
              icon={Award}
              title="Dealer tier priority"
              value={chain(data.tierPriority.map((t) => DEALER_TIER_LABELS[t]))}
            />
            <RuleRow
              icon={Shapes}
              title="Variant priority"
              value={chain(data.variantPriority, "Any variant")}
            />
            <RuleRow
              icon={Palette}
              title="Color priority"
              value={chain(
                data.colorPriority.length ? [...data.colorPriority, "Others"] : [],
                "Any colour",
              )}
            />
          </>
        )}
      </CardContent>

      {data && (
        <ManageRulesDialog
          open={open}
          onOpenChange={setOpen}
          rule={data}
          regionName={regionName}
        />
      )}
    </Card>
  );
}

// ── Reorderable list ────────────────────────────────────────────────────────
function OrderedList({
  items,
  label: labelOf,
  onChange,
}: {
  items: string[];
  label: (v: string) => string;
  onChange: (next: string[]) => void;
}) {
  if (items.length === 0)
    return <p className="text-xs text-muted-foreground">Nothing to order yet.</p>;
  return (
    <ul className="divide-y rounded-lg border">
      {items.map((v, i) => (
        <li key={v} className="flex items-center gap-2 px-2.5 py-1.5">
          <span className="w-5 text-center text-xs text-muted-foreground tabular-nums">
            {i + 1}
          </span>
          <span className="flex-1 text-sm">{labelOf(v)}</span>
          <div className="flex gap-0.5">
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="size-7"
              disabled={i === 0}
              onClick={() => onChange(move(items, i, -1))}
            >
              <ChevronUp className="size-4" />
            </Button>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="size-7"
              disabled={i === items.length - 1}
              onClick={() => onChange(move(items, i, 1))}
            >
              <ChevronDown className="size-4" />
            </Button>
          </div>
        </li>
      ))}
    </ul>
  );
}

// ── Manage dialog (editor) ──────────────────────────────────────────────────
function ManageRulesDialog({
  open,
  onOpenChange,
  rule,
  regionName,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  rule: AllocationRule;
  regionName: (id: string) => string;
}) {
  const update = useUpdateRule();

  const [strategy, setStrategy] = useState<AllocationStrategy>(rule.strategy);
  const [dims, setDims] = useState<RuleDimension[]>(
    rule.rulePriority.length ? rule.rulePriority : [...RULE_DIMENSIONS],
  );
  const [tiers, setTiers] = useState<DealerTier[]>(
    (rule.tierPriority.length ? rule.tierPriority : [...DEALER_TIERS]) as DealerTier[],
  );
  const [regions, setRegions] = useState<string[]>(
    mergeOrder(rule.regionPriority, rule.regionOptions.map((r) => r.id)),
  );
  const [variants, setVariants] = useState<string[]>(
    mergeOrder(rule.variantPriority, rule.variantOptions),
  );
  const [colors, setColors] = useState<string[]>(
    mergeOrder(rule.colorPriority, rule.colorOptions),
  );
  const [matchVariant, setMatchVariant] = useState(rule.matchVariant);
  const [allowPartial, setAllowPartial] = useState(rule.allowPartial);
  const [bufferStock, setBufferStock] = useState(String(rule.bufferStock));
  const [maxPerDealer, setMaxPerDealer] = useState(
    rule.maxPerDealer != null ? String(rule.maxPerDealer) : "",
  );
  const [maxAgeDays, setMaxAgeDays] = useState(
    rule.maxAgeDays != null ? String(rule.maxAgeDays) : "",
  );

  function save() {
    update.mutate(
      {
        strategy,
        matchVariant,
        allowPartial,
        bufferStock: bufferStock ? Number(bufferStock) : 0,
        maxPerDealer: maxPerDealer ? Number(maxPerDealer) : null,
        maxAgeDays: maxAgeDays ? Number(maxAgeDays) : null,
        rulePriority: dims,
        colorPriority: colors,
        tierPriority: tiers,
        regionPriority: regions,
        variantPriority: variants,
      },
      { onSuccess: () => onOpenChange(false) },
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Manage FIFO rules</DialogTitle>
          <DialogDescription>
            Oldest stock always moves first. These orderings only decide who wins
            a scarce unit — drag the arrows to set the preference.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          {/* Method */}
          <div className="space-y-1.5">
            <Label className="text-sm font-medium">Allocation method</Label>
            <Select value={strategy} onValueChange={(v) => setStrategy(v as AllocationStrategy)}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ALLOCATION_STRATEGIES.map((s) => (
                  <SelectItem key={s} value={s}>
                    {STRATEGY_INFO[s].label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">{STRATEGY_INFO[strategy].desc}</p>
          </div>

          <div>
            <Label className="mb-1.5 block text-sm font-medium">
              Rule priority <span className="text-muted-foreground">(tie-break order)</span>
            </Label>
            <OrderedList
              items={dims}
              label={(d) => RULE_DIMENSION_LABELS[d as RuleDimension]}
              onChange={(n) => setDims(n as RuleDimension[])}
            />
          </div>

          <div>
            <Label className="mb-1.5 block text-sm font-medium">Region priority</Label>
            <OrderedList items={regions} label={regionName} onChange={setRegions} />
          </div>

          <div>
            <Label className="mb-1.5 block text-sm font-medium">Dealer tier priority</Label>
            <OrderedList
              items={tiers}
              label={(t) => DEALER_TIER_LABELS[t as DealerTier]}
              onChange={(n) => setTiers(n as DealerTier[])}
            />
          </div>

          <div>
            <Label className="mb-1.5 block text-sm font-medium">Variant priority</Label>
            <OrderedList items={variants} label={(v) => v} onChange={setVariants} />
          </div>

          <div>
            <Label className="mb-1.5 block text-sm font-medium">Color priority</Label>
            <OrderedList items={colors} label={(c) => c} onChange={setColors} />
          </div>

          <div className="space-y-3 border-t pt-4">
            <label className="flex items-start gap-2.5">
              <Checkbox
                checked={matchVariant}
                onCheckedChange={(v) => setMatchVariant(!!v)}
                className="mt-0.5"
              />
              <span className="text-sm">
                Match variant too
                <span className="block text-xs text-muted-foreground">
                  Only allocate a unit whose variant matches the request.
                </span>
              </span>
            </label>
            <label className="flex items-start gap-2.5">
              <Checkbox
                checked={allowPartial}
                onCheckedChange={(v) => setAllowPartial(!!v)}
                className="mt-0.5"
              />
              <span className="text-sm">
                Allow partial fulfilment
                <span className="block text-xs text-muted-foreground">
                  Part-fill a request when stock is short.
                </span>
              </span>
            </label>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1">
              <Label className="text-xs">Safety stock</Label>
              <Input
                type="number"
                min="0"
                placeholder="0"
                value={bufferStock}
                onChange={(e) => setBufferStock(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Max / dealer</Label>
              <Input
                type="number"
                min="1"
                placeholder="No cap"
                value={maxPerDealer}
                onChange={(e) => setMaxPerDealer(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Aging (days)</Label>
              <Input
                type="number"
                min="0"
                placeholder="e.g. 60"
                value={maxAgeDays}
                onChange={(e) => setMaxAgeDays(e.target.value)}
              />
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={save} disabled={update.isPending}>
            {update.isPending ? "Saving…" : "Save rules"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
