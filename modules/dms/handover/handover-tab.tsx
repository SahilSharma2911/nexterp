"use client";

import { useState } from "react";
import {
  Activity,
  Ban,
  BadgeCheck,
  CheckCircle2,
  HandCoins,
  PartyPopper,
  UserRound,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ActivityTimeline } from "@/components/activity-timeline";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { PhotoUploader } from "@/components/photo-uploader";
import { useCanWrite } from "@/components/session-context";
import { useCustomerOptions } from "@/features/customers/queries";
import { cn } from "@/lib/utils";
import { fmtDateTime, fmtMoney } from "@/lib/format";
import {
  HANDOVER_STATUS_LABELS,
  PAYMENT_STATUSES,
  PAYMENT_STATUS_LABELS,
  type HandoverChecklistRow,
  type HandoverRead,
  type HandoverStatus,
  type PaymentStatus,
} from "./schema";
import {
  useAddHandoverPhoto,
  useCancelHandover,
  useCompleteHandover,
  useCreateHandover,
  useRemoveHandoverPhoto,
  useRevokeHandoverSignoff,
  useSignHandover,
  useUpdateHandover,
  useUpdateHandoverItem,
  useVehicleHandover,
} from "./queries";

const statusStyle: Record<HandoverStatus, string> = {
  PENDING: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
  COMPLETED: "bg-emerald-600/15 text-emerald-700 dark:text-emerald-400",
  CANCELLED: "bg-muted text-muted-foreground",
};

function HoStatusBadge({ status }: { status: HandoverStatus }) {
  return (
    <span
      className={cn(
        "inline-flex rounded px-2 py-0.5 text-xs font-medium",
        statusStyle[status],
      )}
    >
      {HANDOVER_STATUS_LABELS[status]}
    </span>
  );
}

function CustomerPaymentCard({
  vehicleId,
  handover,
  readOnly,
}: {
  vehicleId: string;
  handover: HandoverRead;
  readOnly: boolean;
}) {
  const canWrite = useCanWrite("dms") && !readOnly;
  const { data: customerOptions = [] } = useCustomerOptions();
  const update = useUpdateHandover(vehicleId, handover.id);
  const [name, setName] = useState(handover.customerName ?? "");
  const [phone, setPhone] = useState(handover.customerPhone ?? "");
  const [customerId, setCustomerId] = useState(handover.customerId ?? "");
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>(
    handover.paymentStatus,
  );
  const [paymentMode, setPaymentMode] = useState(handover.paymentMode ?? "");
  const [amount, setAmount] = useState(
    handover.amountReceived ? String(handover.amountReceived) : "",
  );

  function save() {
    update.mutate({
      customerId: customerId || null,
      customerName: name || null,
      customerPhone: phone || null,
      paymentStatus,
      paymentMode: paymentMode || null,
      amountReceived: amount ? Number(amount) : 0,
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-sm">
          <UserRound className="size-4 text-muted-foreground" />
          Customer & payment
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label className="text-xs">Link customer (optional)</Label>
            <Select
              value={customerId || undefined}
              disabled={!canWrite}
              onValueChange={(v) => {
                setCustomerId(v);
                const c = customerOptions.find((o) => o.id === v);
                if (c) setName(c.customerName);
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Walk-in / not linked" />
              </SelectTrigger>
              <SelectContent>
                {customerOptions.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.customerName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Customer name</Label>
            <Input
              value={name}
              disabled={!canWrite}
              onChange={(e) => setName(e.target.value)}
              placeholder="Buyer name"
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Phone</Label>
            <Input
              value={phone}
              disabled={!canWrite}
              onChange={(e) => setPhone(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Payment status</Label>
            <Select
              value={paymentStatus}
              disabled={!canWrite}
              onValueChange={(v) => setPaymentStatus(v as PaymentStatus)}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PAYMENT_STATUSES.map((s) => (
                  <SelectItem key={s} value={s}>
                    {PAYMENT_STATUS_LABELS[s]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Payment mode</Label>
            <Input
              value={paymentMode}
              disabled={!canWrite}
              onChange={(e) => setPaymentMode(e.target.value)}
              placeholder="Cash / finance / UPI…"
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Amount received</Label>
            <Input
              type="number"
              value={amount}
              disabled={!canWrite}
              onChange={(e) => setAmount(e.target.value)}
            />
          </div>
        </div>
        {canWrite && (
          <Button size="sm" onClick={save} disabled={update.isPending}>
            Save
          </Button>
        )}
      </CardContent>
    </Card>
  );
}

function ChecklistCard({
  vehicleId,
  handover,
  readOnly,
}: {
  vehicleId: string;
  handover: HandoverRead;
  readOnly: boolean;
}) {
  const canWrite = useCanWrite("dms") && !readOnly;
  const update = useUpdateHandoverItem(vehicleId, handover.id);

  const groups: { category: string; rows: HandoverChecklistRow[] }[] = [];
  for (const row of handover.items) {
    let g = groups.find((x) => x.category === row.category);
    if (!g) {
      g = { category: row.category, rows: [] };
      groups.push(g);
    }
    g.rows.push(row);
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
        <CardTitle className="text-sm">Handover checklist</CardTitle>
        <span className="text-xs tabular-nums text-muted-foreground">
          {handover.itemsDone}/{handover.itemsTotal} done
        </span>
      </CardHeader>
      <CardContent className="space-y-5">
        {groups.map((g) => (
          <div key={g.category}>
            <p className="mb-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">
              {g.category}
            </p>
            <ul className="divide-y rounded-lg border">
              {g.rows.map((row) => (
                <li key={row.id} className="flex items-center gap-3 px-3 py-2">
                  <Checkbox
                    checked={row.done}
                    disabled={!canWrite || update.isPending}
                    onCheckedChange={(v) =>
                      update.mutate({
                        itemId: row.id,
                        values: { done: !!v, note: row.note },
                      })
                    }
                  />
                  <span
                    className={cn(
                      "flex-1 text-sm",
                      row.done && "text-muted-foreground line-through",
                    )}
                  >
                    {row.label}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

function SignoffCard({
  vehicleId,
  handover,
  readOnly,
}: {
  vehicleId: string;
  handover: HandoverRead;
  readOnly: boolean;
}) {
  const canWrite = useCanWrite("dms") && !readOnly;
  const sign = useSignHandover(vehicleId, handover.id);
  const revoke = useRevokeHandoverSignoff(vehicleId, handover.id);
  const [name, setName] = useState(handover.customerName ?? "");

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-sm">
          <BadgeCheck className="size-4 text-muted-foreground" />
          Customer sign-off
        </CardTitle>
      </CardHeader>
      <CardContent>
        {handover.customerSigned ? (
          <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/5 p-3">
            <div>
              <p className="text-sm font-medium">
                {handover.customerSignedName}
              </p>
              <p className="text-xs text-muted-foreground">
                Signed {fmtDateTime(handover.customerSignedAt)}
                {handover.staffSignedBy ? ` · by ${handover.staffSignedBy}` : ""}
              </p>
            </div>
            {canWrite && (
              <Button
                size="sm"
                variant="outline"
                disabled={revoke.isPending}
                onClick={() => revoke.mutate()}
              >
                Revoke
              </Button>
            )}
          </div>
        ) : canWrite ? (
          <div className="flex items-end gap-2">
            <div className="flex-1 space-y-1.5">
              <Label className="text-xs">Customer confirms handover</Label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Customer name as signature"
              />
            </div>
            <Button
              disabled={sign.isPending || !name.trim()}
              onClick={() => sign.mutate({ customerSignedName: name })}
            >
              Capture sign-off
            </Button>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Awaiting sign-off.</p>
        )}
      </CardContent>
    </Card>
  );
}

function HandoverWorkspace({
  vehicleId,
  handover,
  dealerHeld,
}: {
  vehicleId: string;
  handover: HandoverRead;
  dealerHeld?: boolean;
}) {
  const canWrite = useCanWrite("dms") && !dealerHeld;
  const complete = useCompleteHandover(vehicleId, handover.id);
  const cancel = useCancelHandover(vehicleId, handover.id);
  const addPhoto = useAddHandoverPhoto(vehicleId, handover.id);
  const removePhoto = useRemoveHandoverPhoto(vehicleId, handover.id);
  const [cancelOpen, setCancelOpen] = useState(false);

  const done = handover.status === "COMPLETED";
  const cancelled = handover.status === "CANCELLED";
  const readOnly = done || cancelled || !!dealerHeld;
  const ready =
    handover.progress === 100 &&
    handover.customerSigned &&
    !!handover.customerName?.trim();

  return (
    <div className="space-y-4">
      {/* header */}
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-3 py-4">
          <div className="flex items-center gap-2">
            <span className="font-mono text-sm font-medium">
              {handover.name}
            </span>
            <HoStatusBadge status={handover.status} />
          </div>
          {canWrite && !readOnly && (
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                className="text-destructive"
                onClick={() => setCancelOpen(true)}
              >
                <Ban className="size-4" />
                Cancel
              </Button>
              <Button
                size="sm"
                disabled={!ready || complete.isPending}
                onClick={() => complete.mutate()}
              >
                <CheckCircle2 className="size-4" />
                Complete handover
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {done && (
        <Card className="border-emerald-500/40 bg-emerald-500/5">
          <CardContent className="flex items-center gap-3 py-4 text-sm">
            <PartyPopper className="size-5 text-emerald-600 dark:text-emerald-400" />
            <span>
              Delivered to <strong>{handover.customerName}</strong> on{" "}
              {fmtDateTime(handover.completedAt)}.
            </span>
          </CardContent>
        </Card>
      )}

      {/* KPI strip */}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border bg-card p-4">
          <p className="text-xs text-muted-foreground">Checklist</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">
            {handover.progress}%
          </p>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted">
            <div
              className={cn(
                "h-full rounded-full",
                handover.progress >= 100 ? "bg-emerald-500" : "bg-primary",
              )}
              style={{ width: `${handover.progress}%` }}
            />
          </div>
        </div>
        <div className="rounded-xl border bg-card p-4">
          <p className="text-xs text-muted-foreground">Sale value</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">
            {fmtMoney(handover.sellingRate + handover.accessoriesTotal)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            incl. {fmtMoney(handover.accessoriesTotal)} accessories
          </p>
        </div>
        <div className="rounded-xl border bg-card p-4">
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <HandCoins className="size-3.5" />
            Payment
          </p>
          <p className="mt-1 text-sm font-semibold">
            {PAYMENT_STATUS_LABELS[handover.paymentStatus]}
          </p>
          {handover.amountReceived > 0 && (
            <p className="mt-1 text-xs text-muted-foreground">
              {fmtMoney(handover.amountReceived)} received
            </p>
          )}
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <CustomerPaymentCard
            vehicleId={vehicleId}
            handover={handover}
            readOnly={readOnly}
          />
          <ChecklistCard
            vehicleId={vehicleId}
            handover={handover}
            readOnly={readOnly}
          />
          <SignoffCard
            vehicleId={vehicleId}
            handover={handover}
            readOnly={readOnly}
          />
        </div>
        <div className="space-y-4">
          {handover.accessories.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Accessories sold</CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <ul className="divide-y text-sm">
                  {handover.accessories.map((a) => (
                    <li
                      key={a.id}
                      className="flex items-center justify-between gap-2 px-4 py-2"
                    >
                      <span>
                        <span className="block">{a.itemName}</span>
                        <span className="font-mono text-[11px] text-muted-foreground">
                          {a.itemCode}
                        </span>
                      </span>
                      <span className="tabular-nums text-muted-foreground">
                        {a.qty} × {fmtMoney(a.rate)} = {fmtMoney(a.amount)}
                      </span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Handover photos</CardTitle>
            </CardHeader>
            <CardContent>
              <PhotoUploader
                photos={handover.photos}
                canWrite={canWrite && !readOnly}
                onAdd={(url) => addPhoto.mutateAsync({ url })}
                onRemove={(id) => removePhoto.mutate(id)}
                emptyLabel="No photos"
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sm">
                <Activity className="size-4 text-muted-foreground" />
                Activity
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ActivityTimeline
                items={handover.events.map((e) => ({
                  id: e.id,
                  title: e.message,
                  at: e.at,
                  meta: e.byUser,
                  icon: Activity,
                }))}
              />
            </CardContent>
          </Card>
        </div>
      </div>

      <ConfirmDialog
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        title={<>Cancel {handover.name}?</>}
        description="The handover is cancelled. You can start a fresh one for this vehicle."
        confirmLabel="Cancel handover"
        onConfirm={async () => {
          await cancel.mutateAsync();
        }}
      />
    </div>
  );
}

function StartHandover({ vehicleId }: { vehicleId: string }) {
  const create = useCreateHandover(vehicleId);
  return (
    <Card>
      <CardContent className="flex flex-col items-start gap-3 py-6">
        <p className="text-sm text-muted-foreground">
          The vehicle has passed PDI and is ready for customer handover.
        </p>
        <Button disabled={create.isPending} onClick={() => create.mutate({})}>
          <CheckCircle2 className="size-4" />
          Start handover
        </Button>
      </CardContent>
    </Card>
  );
}

export function HandoverTab({
  vehicleId,
  vehicleStatus,
  dealerHeld,
}: {
  vehicleId: string;
  vehicleStatus: string;
  // The unit is at a dealer, so handover/delivery is the dealer's job (done in
  // their portal). Staff can watch but can't run it on their behalf.
  dealerHeld?: boolean;
}) {
  const canWrite = useCanWrite("dms") && !dealerHeld;
  const { data: handover, isLoading } = useVehicleHandover(vehicleId);

  if (isLoading) return <Skeleton className="h-64 w-full rounded-xl" />;

  if (!handover) {
    if (dealerHeld)
      return (
        <Card className="p-6 text-sm text-muted-foreground">
          Delivery to the customer is handled by the dealer in their portal.
        </Card>
      );
    if (vehicleStatus === "PDI_DONE" && canWrite)
      return <StartHandover vehicleId={vehicleId} />;
    if (vehicleStatus === "DELIVERED")
      return (
        <Card className="p-6 text-sm text-muted-foreground">
          This vehicle has already been delivered.
        </Card>
      );
    return (
      <Card className="p-6 text-sm text-muted-foreground">
        The vehicle must pass its Pre-Delivery Inspection before handover.
      </Card>
    );
  }

  return (
    <HandoverWorkspace
      vehicleId={vehicleId}
      handover={handover}
      dealerHeld={dealerHeld}
    />
  );
}
