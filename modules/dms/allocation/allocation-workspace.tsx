"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Activity,
  Factory,
  Settings2,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useCanWrite } from "@/components/session-context";
import { cn } from "@/lib/utils";
import { fmtDateTime } from "@/lib/format";
import { FifoAgingCard } from "@/modules/dms/vehicles/fifo-aging-card";
import {
  ALLOCATION_STATUS_LABELS,
  ALLOCATION_STRATEGIES,
  PRIORITY_LABELS,
  STRATEGY_INFO,
  type AllocationRule,
  type AllocationStatus,
  type AllocationStrategy,
} from "./schema";
import {
  useAllocationActivity,
  useAllocationPreview,
  useAllocationRequests,
  useAllocationRule,
  useCancelRequest,
  useCommitAllocation,
  useDeleteRequest,
  useSendToProduction,
  useUpdateRule,
} from "./queries";

const statusStyle: Record<AllocationStatus, string> = {
  PENDING: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
  PARTIAL: "bg-sky-500/15 text-sky-600 dark:text-sky-400",
  FULFILLED: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
  CANCELLED: "bg-muted text-muted-foreground",
};

function RuleToggle({
  checked,
  disabled,
  onChange,
  label,
  hint,
}: {
  checked: boolean;
  disabled: boolean;
  onChange: (v: boolean) => void;
  label: string;
  hint: string;
}) {
  return (
    <label className="flex items-start gap-2.5">
      <Checkbox
        checked={checked}
        disabled={disabled}
        onCheckedChange={(v) => onChange(!!v)}
        className="mt-0.5"
      />
      <span>
        <span className="text-sm font-medium">{label}</span>
        <span className="block text-xs text-muted-foreground">{hint}</span>
      </span>
    </label>
  );
}

export function AllocationWorkspace() {
  const canWrite = useCanWrite("dms");
  const commit = useCommitAllocation();
  const [previewOpen, setPreviewOpen] = useState(false);

  return (
    <div className="space-y-4">
      {/* Hero — what the engine does + the one action */}
      <div className="flex flex-col gap-3 overflow-hidden rounded-2xl border bg-gradient-to-br from-primary/10 via-primary/5 to-transparent p-5 sm:flex-row sm:items-center">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
          <Sparkles className="size-6" />
        </span>
        <div className="flex-1">
          <h2 className="text-base font-bold tracking-tight">Auto-allocate</h2>
          <p className="text-sm text-muted-foreground">
            Matches in-stock vehicles to open dealer demand using your policy, then shows a
            preview before anything is committed.
          </p>
        </div>
        {canWrite && (
          <Button className="shrink-0" onClick={() => setPreviewOpen(true)}>
            <Sparkles className="size-4" />
            Run auto-allocate
          </Button>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <RequestsCard canWrite={canWrite} />
          <FifoAgingCard showAllocationLink={false} />
          <ActivityCard />
        </div>
        <RulesCard canWrite={canWrite} />
      </div>

      {canWrite && (
        <>
          <PreviewDialog
            open={previewOpen}
            onOpenChange={setPreviewOpen}
            committing={commit.isPending}
            onConfirm={() =>
              commit.mutate(undefined, {
                onSuccess: () => setPreviewOpen(false),
              })
            }
          />
        </>
      )}
    </div>
  );
}

function RequestsCard({ canWrite }: { canWrite: boolean }) {
  const { data, isLoading } = useAllocationRequests();
  const cancel = useCancelRequest();
  const del = useDeleteRequest();
  const sendProd = useSendToProduction();

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Activity className="size-4 text-muted-foreground" />
          Allocation requests (demand)
        </CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        {isLoading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-9 w-full" />
            ))}
          </div>
        ) : !data || data.length === 0 ? (
          <p className="p-4 text-sm text-muted-foreground">
            No requests yet. Raise them in Dealer Requests, then run auto-allocate.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-[11px] tracking-wider text-muted-foreground uppercase">
                  <th className="p-3 font-medium">Request</th>
                  <th className="p-3 font-medium">Dealer</th>
                  <th className="p-3 font-medium">Model</th>
                  <th className="p-3 text-right font-medium">Qty</th>
                  <th className="p-3 font-medium">Priority</th>
                  <th className="p-3 font-medium">Status</th>
                  {canWrite && <th className="w-10 p-3" />}
                </tr>
              </thead>
              <tbody>
                {data.map((r) => {
                  const open = r.status === "PENDING" || r.status === "PARTIAL";
                  return (
                    <tr key={r.id} className="border-b last:border-0">
                      <td className="p-3 font-mono text-xs">{r.name}</td>
                      <td className="p-3">
                        <Link
                          href={`/dms/dealers/${r.dealerId}`}
                          className="text-primary hover:underline"
                        >
                          {r.dealer}
                        </Link>
                        <span className="ml-2 rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                          {r.dealerType === "DISTRIBUTOR" ? "Distributor" : "Dealer"}
                        </span>
                        {r.sentToProduction && (
                          <span className="ml-1 rounded bg-blue-500/15 px-1.5 py-0.5 text-[10px] font-medium text-blue-600 dark:text-blue-400">
                            → Production
                          </span>
                        )}
                      </td>
                      <td className="p-3">
                        {r.model}
                        {r.variant && (
                          <span className="text-muted-foreground">
                            {" "}
                            · {r.variant}
                          </span>
                        )}
                      </td>
                      <td className="p-3 text-right tabular-nums">
                        {r.qtyAllocated}/{r.qty}
                      </td>
                      <td className="p-3 text-muted-foreground">
                        {PRIORITY_LABELS[r.priority] ?? r.priority}
                      </td>
                      <td className="p-3">
                        <span
                          className={cn(
                            "inline-flex rounded px-2 py-0.5 text-xs font-medium",
                            statusStyle[r.status],
                          )}
                        >
                          {ALLOCATION_STATUS_LABELS[r.status]}
                        </span>
                      </td>
                      {canWrite && (
                        <td className="p-2 text-right">
                          {open &&
                            r.qtyAllocated < r.qty &&
                            !r.sentToProduction && (
                              <Button
                                variant="ghost"
                                size="icon"
                                className="size-7"
                                title="Send shortfall to Production"
                                disabled={sendProd.isPending}
                                onClick={() => sendProd.mutate(r.id)}
                              >
                                <Factory className="size-3.5" />
                              </Button>
                            )}
                          {open ? (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="size-7"
                              title="Cancel request"
                              disabled={cancel.isPending}
                              onClick={() => cancel.mutate(r.id)}
                            >
                              <X className="size-3.5" />
                            </Button>
                          ) : (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="size-7"
                              title="Delete request"
                              disabled={del.isPending}
                              onClick={() => del.mutate(r.id)}
                            >
                              <Trash2 className="size-3.5" />
                            </Button>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function RulesCard({ canWrite }: { canWrite: boolean }) {
  const { data, isLoading } = useAllocationRule();
  return (
    <Card className="h-fit">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Settings2 className="size-4 text-muted-foreground" />
          Allocation policy
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {isLoading || !data ? (
          Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-10 w-full" />
          ))
        ) : (
          <RulesForm initial={data} canWrite={canWrite} />
        )}
      </CardContent>
    </Card>
  );
}

function NumberRule({
  label,
  hint,
  value,
  placeholder,
  disabled,
  onChange,
}: {
  label: string;
  hint: string;
  value: string;
  placeholder?: string;
  disabled: boolean;
  onChange: (v: string) => void;
}) {
  return (
    <div className="space-y-1.5">
      <Label className="text-sm font-medium">{label}</Label>
      <Input
        type="number"
        min="0"
        placeholder={placeholder}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
      />
      <p className="text-xs text-muted-foreground">{hint}</p>
    </div>
  );
}

function RulesForm({
  initial,
  canWrite,
}: {
  initial: AllocationRule;
  canWrite: boolean;
}) {
  const update = useUpdateRule();
  const [form, setForm] = useState({
    strategy: initial.strategy as AllocationStrategy,
    matchVariant: initial.matchVariant,
    allowPartial: initial.allowPartial,
    bufferStock: String(initial.bufferStock),
    maxPerDealer: initial.maxPerDealer != null ? String(initial.maxPerDealer) : "",
    maxAgeDays: initial.maxAgeDays != null ? String(initial.maxAgeDays) : "",
  });

  return (
    <div className="space-y-4">
      {/* Strategy */}
      <div className="space-y-1.5">
        <Label className="text-sm font-medium">Allocation strategy</Label>
        <Select
          value={form.strategy}
          disabled={!canWrite}
          onValueChange={(v) => setForm((s) => ({ ...s, strategy: v as AllocationStrategy }))}
        >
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
        <p className="text-xs text-muted-foreground">{STRATEGY_INFO[form.strategy].desc}</p>
      </div>

      <div className="h-px bg-border" />

      <RuleToggle
        checked={form.matchVariant}
        disabled={!canWrite}
        onChange={(v) => setForm((s) => ({ ...s, matchVariant: v }))}
        label="Match variant too"
        hint="Model always matches; turn this on to also require the same variant (colour / trim)."
      />
      <RuleToggle
        checked={form.allowPartial}
        disabled={!canWrite}
        onChange={(v) => setForm((s) => ({ ...s, allowPartial: v }))}
        label="Allow partial fulfilment"
        hint="Part-fill a request when stock is short. Off = a request is skipped unless it can be filled in full."
      />

      <div className="h-px bg-border" />

      <NumberRule
        label="Safety stock (per model)"
        hint="Keep this many units of each model unallocated as a buffer. 0 = allocate everything."
        value={form.bufferStock}
        placeholder="0"
        disabled={!canWrite}
        onChange={(v) => setForm((s) => ({ ...s, bufferStock: v }))}
      />
      <NumberRule
        label="Max per dealer · per run"
        hint="Cap how many units one dealer can receive in a single auto-allocate. Blank = no cap."
        value={form.maxPerDealer}
        placeholder="No cap"
        disabled={!canWrite}
        onChange={(v) => setForm((s) => ({ ...s, maxPerDealer: v }))}
      />
      <NumberRule
        label="Aging flag (days)"
        hint="Highlight stock sitting longer than this as aging."
        value={form.maxAgeDays}
        placeholder="e.g. 60"
        disabled={!canWrite}
        onChange={(v) => setForm((s) => ({ ...s, maxAgeDays: v }))}
      />

      {canWrite && (
        <Button
          size="sm"
          className="w-full"
          disabled={update.isPending}
          onClick={() =>
            update.mutate({
              strategy: form.strategy,
              matchVariant: form.matchVariant,
              allowPartial: form.allowPartial,
              bufferStock: form.bufferStock ? Number(form.bufferStock) : 0,
              maxPerDealer: form.maxPerDealer ? Number(form.maxPerDealer) : null,
              maxAgeDays: form.maxAgeDays ? Number(form.maxAgeDays) : null,
            })
          }
        >
          {update.isPending ? "Saving…" : "Save policy"}
        </Button>
      )}
    </div>
  );
}

function ActivityCard() {
  const { data, isLoading } = useAllocationActivity();
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Activity className="size-4 text-muted-foreground" />
          Allocation activity
        </CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        {isLoading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-8 w-full" />
            ))}
          </div>
        ) : !data || data.length === 0 ? (
          <p className="p-4 text-sm text-muted-foreground">
            No allocations yet.
          </p>
        ) : (
          <ul className="divide-y text-sm">
            {data.map((e) => (
              <li
                key={e.id}
                className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5"
              >
                <Link
                  href={`/dms/vehicles/${e.vehicleId}`}
                  className="font-mono text-xs text-primary hover:underline"
                >
                  {e.vin}
                </Link>
                <span className="text-muted-foreground">{e.model}</span>
                <span className="text-muted-foreground">→ {e.dealer ?? "—"}</span>
                <span className="ml-auto flex items-center gap-2 text-xs text-muted-foreground">
                  {e.byUser && <span>{e.byUser}</span>}
                  <span>{fmtDateTime(e.at)}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function PreviewDialog({
  open,
  onOpenChange,
  onConfirm,
  committing,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onConfirm: () => void;
  committing: boolean;
}) {
  const { data, isLoading } = useAllocationPreview(open);
  const nothing = data && data.lines.length === 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="size-4 text-primary" />
            Auto-allocate preview
          </DialogTitle>
          <DialogDescription>
            Your allocation policy applied — review the plan before committing. Nothing is
            allocated until you confirm.
          </DialogDescription>
        </DialogHeader>

        {isLoading ? (
          <div className="space-y-2 py-2">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-16 w-full" />
            ))}
          </div>
        ) : nothing ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            No matching in-stock vehicles for the open requests.
          </p>
        ) : (
          <div className="space-y-3 py-2">
            {data?.lines.map((line) => (
              <div
                key={line.requestId}
                className="rounded-lg border p-3 text-sm"
              >
                <div className="mb-2 flex items-center justify-between">
                  <span>
                    <span className="font-mono text-xs">{line.requestName}</span>{" "}
                    → <span className="font-medium">{line.dealer}</span>
                  </span>
                  <Badge variant="secondary">
                    {line.vehicles.length} of {line.need}
                  </Badge>
                </div>
                <ul className="space-y-1">
                  {line.vehicles.map((v) => (
                    <li
                      key={v.id}
                      className="flex items-center justify-between text-xs"
                    >
                      <span className="font-mono">{v.vin}</span>
                      <span className="text-muted-foreground">
                        {[v.model, v.variant].filter(Boolean).join(" · ")} ·{" "}
                        {v.daysInStock}d in stock
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            {data && data.unmatched.length > 0 && (
              <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-700 dark:text-amber-300">
                <span className="font-semibold">Short on stock:</span>{" "}
                {data.unmatched
                  .map(
                    (u) =>
                      `${u.requestName} (${u.short}× ${u.model}${u.variant ? " " + u.variant : ""})`,
                  )
                  .join(", ")}
              </div>
            )}
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={committing || isLoading || nothing}
            onClick={onConfirm}
          >
            {committing
              ? "Allocating…"
              : `Confirm & allocate ${data?.totalVehicles ?? ""}`.trim()}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
