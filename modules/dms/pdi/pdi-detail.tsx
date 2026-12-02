"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Ban, Car, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { useCanWrite } from "@/components/session-context";
import { cn } from "@/lib/utils";
import { PdiStatusBadge } from "./columns";
import { PdiChecklist } from "./pdi-checklist";
import { PdiPhotos } from "./pdi-photos";
import { PdiDefects } from "./pdi-defects";
import { PdiSignoff } from "./pdi-signoff";
import { PdiDetailsCard, PdiActivity } from "./pdi-info";
import { usePdi, useCancelPdi, useDeletePdi } from "./queries";

function Kpi({
  label,
  value,
  tone,
  children,
}: {
  label: string;
  value?: React.ReactNode;
  tone?: "positive" | "negative" | "warning";
  children?: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border bg-card p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      {value != null && (
        <p
          className={cn(
            "mt-1 text-2xl font-semibold tabular-nums",
            tone === "negative" && "text-red-600 dark:text-red-400",
            tone === "warning" && "text-amber-600 dark:text-amber-400",
            tone === "positive" && "text-emerald-600 dark:text-emerald-400",
          )}
        >
          {value}
        </p>
      )}
      {children}
    </div>
  );
}

export function PdiDetail({
  pdiId,
  embedded,
}: {
  pdiId: string;
  embedded?: boolean;
}) {
  const router = useRouter();
  const canWrite = useCanWrite("dms");
  const { data: pdi, isLoading } = usePdi(pdiId);
  const cancel = useCancelPdi(pdiId);
  const del = useDeletePdi();
  const [cancelOpen, setCancelOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  if (isLoading || !pdi) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-9 w-64" />
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  const v = pdi.vehicle;
  const vehicleLabel = [v.model, v.variant].filter(Boolean).join(" ");
  const readOnly = pdi.status === "CANCELLED";
  const canCancel =
    canWrite && pdi.status !== "CANCELLED" && pdi.status !== "SIGNED_OFF";

  return (
    <div className="space-y-6">
      {/* header */}
      <div className="flex flex-col gap-4">
        {!embedded && (
          <Link
            href="/dms/pdi"
            className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-4" />
            All inspections
          </Link>
        )}

        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="relative size-16 shrink-0 overflow-hidden rounded-lg border bg-muted/40">
              {v.imageUrl ? (
                <Image
                  src={v.imageUrl}
                  alt={v.vin}
                  fill
                  sizes="64px"
                  className="object-cover"
                  unoptimized
                />
              ) : (
                <span className="flex size-full items-center justify-center">
                  <Car className="size-6 text-muted-foreground" />
                </span>
              )}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-semibold">{pdi.name}</h1>
                <PdiStatusBadge status={pdi.status} />
              </div>
              <p className="mt-0.5 text-sm text-muted-foreground">
                <Link
                  href={`/dms/vehicles/${v.id}`}
                  className="font-mono text-primary hover:underline"
                >
                  {v.vin}
                </Link>
                {vehicleLabel && <span> · {vehicleLabel}</span>}
                {v.color && <span> · {v.color}</span>}
                {v.dealerName && <span> · {v.dealerName}</span>}
              </p>
            </div>
          </div>

          {canWrite && (
            <div className="flex items-center gap-2">
              {canCancel && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setCancelOpen(true)}
                >
                  <Ban className="size-4" />
                  Cancel PDI
                </Button>
              )}
              {!embedded && (
                <Button
                  variant="outline"
                  size="sm"
                  className="text-destructive"
                  onClick={() => setDeleteOpen(true)}
                >
                  <Trash2 className="size-4" />
                  Delete
                </Button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* KPI strip */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Kpi label="Overall Progress">
          <p className="mt-1 text-2xl font-semibold tabular-nums">
            {pdi.progress}%
          </p>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted">
            <div
              className={cn(
                "h-full rounded-full",
                pdi.progress >= 100 ? "bg-emerald-500" : "bg-primary",
              )}
              style={{ width: `${Math.min(100, pdi.progress)}%` }}
            />
          </div>
        </Kpi>
        <Kpi
          label="Checks"
          value={`${pdi.itemCount - pdi.pendingCount}/${pdi.itemCount}`}
        />
        <Kpi label="Passed" value={pdi.passCount} tone="positive" />
        <Kpi
          label="Failed"
          value={pdi.failCount}
          tone={pdi.failCount > 0 ? "negative" : undefined}
        />
        <Kpi
          label="Open defects"
          value={pdi.openDefects}
          tone={pdi.openDefects > 0 ? "warning" : undefined}
        />
      </div>

      {/* workspace grid: 2/3 main + 1/3 side */}
      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <PdiChecklist
            pdiId={pdi.id}
            items={pdi.items}
            passCount={pdi.passCount}
            itemCount={pdi.itemCount}
            readOnly={readOnly}
          />
          <PdiDefects
            pdiId={pdi.id}
            defects={pdi.defects}
            readOnly={readOnly}
          />
          <PdiSignoff
            pdiId={pdi.id}
            signoffs={pdi.signoffs}
            signedCount={pdi.signedCount}
            signoffTotal={pdi.signoffTotal}
            readOnly={readOnly}
          />
        </div>
        <div className="space-y-6">
          <PdiPhotos pdiId={pdi.id} photos={pdi.photos} readOnly={readOnly} />
          <PdiDetailsCard pdi={pdi} readOnly={readOnly} />
          <PdiActivity activity={pdi.activity} />
        </div>
      </div>

      {readOnly && (
        <Card className="border-dashed p-4 text-sm text-muted-foreground">
          This PDI was cancelled and is read-only.
        </Card>
      )}

      <ConfirmDialog
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        title={<>Cancel {pdi.name}?</>}
        description="The inspection is marked cancelled and becomes read-only. You can still open a fresh PDI for this vehicle."
        confirmLabel="Cancel PDI"
        onConfirm={async () => {
          await cancel.mutateAsync();
        }}
      />

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={<>Delete {pdi.name}?</>}
        description="This permanently removes the inspection, its checklist, photos, defects and sign-offs. This can't be undone."
        onConfirm={async () => {
          await del.mutateAsync(pdi.id);
          router.push("/dms/pdi");
        }}
      />
    </div>
  );
}
