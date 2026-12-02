"use client";

import { useState } from "react";
import {
  Ban,
  Check,
  Minus,
  PackageCheck,
  Truck,
  X,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { PhotoUploader } from "@/components/photo-uploader";
import { useCanWrite } from "@/components/session-context";
import { cn } from "@/lib/utils";
import { fmtDateTime } from "@/lib/format";
import {
  CONDITION_STATUS_LABELS,
  GATE_PASS_STATUS_LABELS,
  type ConditionStatus,
  type GatePassItemRow,
  type GatePassPhase,
  type GatePassRead,
  type GatePassStatus,
} from "./schema";
import {
  useAddGatePassPhoto,
  useArriveGatePass,
  useCancelGatePass,
  useCreateGatePass,
  useRemoveGatePassPhoto,
  useUpdateGatePassItem,
  useVehicleGatePasses,
} from "./queries";

const statusStyle: Record<GatePassStatus, string> = {
  IN_TRANSIT: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
  ARRIVED: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
  CANCELLED: "bg-muted text-muted-foreground",
};

function GpStatusBadge({ status }: { status: GatePassStatus }) {
  return (
    <span
      className={cn(
        "inline-flex rounded px-2 py-0.5 text-xs font-medium",
        statusStyle[status],
      )}
    >
      {GATE_PASS_STATUS_LABELS[status]}
    </span>
  );
}

const CONDITION_OPTS: {
  value: ConditionStatus;
  icon: typeof Check;
  cls: string;
}[] = [
  {
    value: "PASS",
    icon: Check,
    cls: "data-[on=true]:bg-emerald-500 data-[on=true]:text-white data-[on=true]:border-emerald-500",
  },
  {
    value: "FAIL",
    icon: X,
    cls: "data-[on=true]:bg-red-500 data-[on=true]:text-white data-[on=true]:border-red-500",
  },
  {
    value: "NA",
    icon: Minus,
    cls: "data-[on=true]:bg-muted-foreground data-[on=true]:text-white data-[on=true]:border-muted-foreground",
  },
];

function PhaseBlock({
  vehicleId,
  pass,
  phase,
  title,
  items,
  photos,
  canWrite,
}: {
  vehicleId: string;
  pass: GatePassRead;
  phase: GatePassPhase;
  title: string;
  items: GatePassItemRow[];
  photos: GatePassRead["dispatchPhotos"];
  canWrite: boolean;
}) {
  const addPhoto = useAddGatePassPhoto(vehicleId, pass.id);
  const removePhoto = useRemoveGatePassPhoto(vehicleId, pass.id);
  const update = useUpdateGatePassItem(vehicleId, pass.id);

  return (
    <div className="space-y-3">
      <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
        {title}
      </p>
      <ul className="divide-y rounded-lg border">
        {items.map((row) => {
          const on = (v: ConditionStatus) => row.status === v;
          return (
            <li
              key={row.id}
              className="flex items-center justify-between gap-3 px-3 py-2"
            >
              <span className="min-w-0 flex-1 text-sm">{row.label}</span>
              <div className="flex shrink-0 items-center gap-1">
                {CONDITION_OPTS.map((o) => {
                  const Icon = o.icon;
                  return (
                    <button
                      key={o.value}
                      type="button"
                      data-on={on(o.value)}
                      disabled={!canWrite || update.isPending}
                      title={CONDITION_STATUS_LABELS[o.value]}
                      onClick={() =>
                        update.mutate({
                          itemId: row.id,
                          values: {
                            status: on(o.value) ? "PENDING" : o.value,
                            note: row.note,
                          },
                        })
                      }
                      className={cn(
                        "inline-flex size-7 items-center justify-center rounded-md border bg-background text-muted-foreground transition-colors hover:bg-muted disabled:opacity-60",
                        o.cls,
                      )}
                    >
                      <Icon className="size-4" />
                    </button>
                  );
                })}
              </div>
            </li>
          );
        })}
      </ul>
      <PhotoUploader
        photos={photos}
        canWrite={canWrite}
        onAdd={(url) => addPhoto.mutateAsync({ phase, url })}
        onRemove={(id) => removePhoto.mutate(id)}
        emptyLabel="No photos"
      />
    </div>
  );
}

function GatePassWorkspace({
  vehicleId,
  pass,
}: {
  vehicleId: string;
  pass: GatePassRead;
}) {
  const canWrite = useCanWrite("dms");
  const arrive = useArriveGatePass(vehicleId, pass.id);
  const cancel = useCancelGatePass(vehicleId, pass.id);
  const [receivedBy, setReceivedBy] = useState("");
  const [cancelOpen, setCancelOpen] = useState(false);
  const inTransit = pass.status === "IN_TRANSIT";
  const editable = canWrite && inTransit;

  const detail = [
    pass.transporter && `Transporter: ${pass.transporter}`,
    pass.vehicleNo && `Carrier: ${pass.vehicleNo}`,
    pass.driverName &&
      `Driver: ${pass.driverName}${pass.driverPhone ? ` (${pass.driverPhone})` : ""}`,
    pass.destination && `To: ${pass.destination}`,
    pass.eta && `ETA: ${fmtDateTime(pass.eta)}`,
  ].filter(Boolean) as string[];

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
        <CardTitle className="flex items-center gap-2 text-sm">
          <Truck className="size-4 text-muted-foreground" />
          {pass.name}
          <GpStatusBadge status={pass.status} />
        </CardTitle>
        {canWrite && inTransit && (
          <Button
            size="sm"
            variant="outline"
            className="text-destructive"
            onClick={() => setCancelOpen(true)}
          >
            <Ban className="size-4" />
            Cancel dispatch
          </Button>
        )}
      </CardHeader>
      <CardContent className="space-y-5">
        {detail.length > 0 && (
          <div className="flex flex-wrap gap-x-4 gap-y-1 rounded-lg border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
            {detail.map((d) => (
              <span key={d}>{d}</span>
            ))}
          </div>
        )}

        {/* KPIs */}
        <div className="grid grid-cols-3 gap-3">
          <div className="rounded-lg border p-3">
            <p className="text-xs text-muted-foreground">Dispatch checks</p>
            <p className="mt-1 text-lg font-semibold tabular-nums">
              {pass.dispatchChecked}/{pass.dispatchTotal}
            </p>
          </div>
          <div className="rounded-lg border p-3">
            <p className="text-xs text-muted-foreground">Arrival checks</p>
            <p className="mt-1 text-lg font-semibold tabular-nums">
              {pass.arrivalChecked}/{pass.arrivalTotal}
            </p>
          </div>
          <div className="rounded-lg border p-3">
            <p className="text-xs text-muted-foreground">Damage noted</p>
            <p
              className={cn(
                "mt-1 text-lg font-semibold tabular-nums",
                pass.damageCount > 0 && "text-red-600 dark:text-red-400",
              )}
            >
              {pass.damageCount}
            </p>
          </div>
        </div>

        <PhaseBlock
          vehicleId={vehicleId}
          pass={pass}
          phase="DISPATCH"
          title="Condition at dispatch"
          items={pass.dispatchItems}
          photos={pass.dispatchPhotos}
          canWrite={editable}
        />

        <PhaseBlock
          vehicleId={vehicleId}
          pass={pass}
          phase="ARRIVAL"
          title="Condition on arrival"
          items={pass.arrivalItems}
          photos={pass.arrivalPhotos}
          canWrite={editable}
        />

        {editable && (
          <div className="flex flex-wrap items-end gap-2 rounded-lg border bg-muted/30 p-3">
            <div className="flex-1 space-y-1.5">
              <Label className="text-xs">Received by</Label>
              <Input
                value={receivedBy}
                onChange={(e) => setReceivedBy(e.target.value)}
                placeholder="Name of receiver at the dealer"
              />
            </div>
            <Button
              disabled={arrive.isPending}
              onClick={() =>
                arrive.mutate({ receivedBy: receivedBy || null })
              }
            >
              <PackageCheck className="size-4" />
              Mark arrived
            </Button>
          </div>
        )}

        {/* Activity */}
        {pass.events.length > 0 && (
          <div>
            <p className="mb-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">
              Activity
            </p>
            <ul className="divide-y rounded-lg border">
              {pass.events.map((e) => (
                <li key={e.id} className="px-3 py-2 text-sm">
                  <p>{e.message}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {e.byUser ? `${e.byUser} · ` : ""}
                    {fmtDateTime(e.at)}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        )}
      </CardContent>

      <ConfirmDialog
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        title={<>Cancel {pass.name}?</>}
        description="The dispatch is cancelled and the vehicle goes back to the allocated stage. You can dispatch it again."
        confirmLabel="Cancel dispatch"
        onConfirm={async () => {
          await cancel.mutateAsync();
        }}
      />
    </Card>
  );
}

function DispatchForm({ vehicleId }: { vehicleId: string }) {
  const create = useCreateGatePass(vehicleId);
  const [f, setF] = useState({
    transporter: "",
    vehicleNo: "",
    driverName: "",
    driverPhone: "",
    origin: "",
    destination: "",
    eta: "",
    remarks: "",
  });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setF((s) => ({ ...s, [k]: e.target.value }));

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-sm">
          <Truck className="size-4 text-muted-foreground" />
          Dispatch to dealer
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Transporter">
            <Input value={f.transporter} onChange={set("transporter")} placeholder="Logistics company" />
          </Field>
          <Field label="Carrier / truck no.">
            <Input value={f.vehicleNo} onChange={set("vehicleNo")} placeholder="MH12 AB 1234" />
          </Field>
          <Field label="Driver name">
            <Input value={f.driverName} onChange={set("driverName")} />
          </Field>
          <Field label="Driver phone">
            <Input value={f.driverPhone} onChange={set("driverPhone")} />
          </Field>
          <Field label="Origin">
            <Input value={f.origin} onChange={set("origin")} placeholder="Warehouse / hub" />
          </Field>
          <Field label="Destination">
            <Input value={f.destination} onChange={set("destination")} placeholder="Dealer / showroom" />
          </Field>
          <Field label="Expected arrival">
            <Input type="datetime-local" value={f.eta} onChange={set("eta")} />
          </Field>
          <Field label="Remarks">
            <Input value={f.remarks} onChange={set("remarks")} />
          </Field>
        </div>
        <Button
          disabled={create.isPending}
          onClick={() =>
            create.mutate({
              transporter: f.transporter || null,
              vehicleNo: f.vehicleNo || null,
              driverName: f.driverName || null,
              driverPhone: f.driverPhone || null,
              origin: f.origin || null,
              destination: f.destination || null,
              eta: f.eta || null,
              remarks: f.remarks || null,
            })
          }
        >
          <Truck className="size-4" />
          {create.isPending ? "Dispatching…" : "Dispatch — open gate pass"}
        </Button>
      </CardContent>
    </Card>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs">{label}</Label>
      {children}
    </div>
  );
}

function HistoryPass({ pass }: { pass: GatePassRead }) {
  return (
    <div className="rounded-lg border p-3 text-sm">
      <div className="flex items-center gap-2">
        <span className="font-mono text-xs">{pass.name}</span>
        <GpStatusBadge status={pass.status} />
        {pass.arrivedAt && (
          <span className="text-xs text-muted-foreground">
            arrived {fmtDateTime(pass.arrivedAt)}
          </span>
        )}
      </div>
      {(pass.transporter || pass.destination) && (
        <p className="mt-1 text-xs text-muted-foreground">
          {[pass.transporter, pass.destination && `→ ${pass.destination}`]
            .filter(Boolean)
            .join(" · ")}
        </p>
      )}
    </div>
  );
}

export function TransportTab({
  vehicleId,
  vehicleStatus,
}: {
  vehicleId: string;
  vehicleStatus: string;
}) {
  const canWrite = useCanWrite("dms");
  const { data: passes = [], isLoading } = useVehicleGatePasses(vehicleId);

  if (isLoading) {
    return <Skeleton className="h-64 w-full rounded-xl" />;
  }

  const active = passes.find((p) => p.status === "IN_TRANSIT");
  const history = passes.filter((p) => p.id !== active?.id);

  return (
    <div className="space-y-4">
      {active ? (
        <GatePassWorkspace vehicleId={vehicleId} pass={active} />
      ) : vehicleStatus === "ALLOCATED" ? (
        canWrite ? (
          <DispatchForm vehicleId={vehicleId} />
        ) : (
          <Card className="p-6 text-sm text-muted-foreground">
            This vehicle is ready to dispatch.
          </Card>
        )
      ) : vehicleStatus === "IN_STOCK" ? (
        <Card className="p-6 text-sm text-muted-foreground">
          Allocate this vehicle to a dealer before dispatching it.
        </Card>
      ) : (
        history.length === 0 && (
          <Card className="p-6 text-sm text-muted-foreground">
            No transport record for this vehicle.
          </Card>
        )
      )}

      {history.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Transport history</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {history.map((p) => (
              <HistoryPass key={p.id} pass={p} />
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
