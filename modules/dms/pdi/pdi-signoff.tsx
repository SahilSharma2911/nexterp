"use client";

import { useState } from "react";
import { BadgeCheck, CircleUserRound } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { useCanWrite } from "@/components/session-context";
import { cn } from "@/lib/utils";
import { fmtDateTime } from "@/lib/format";
import { SIGNOFF_ROLE_LABELS, type PdiSignoffRow } from "./schema";
import { useSetPdiSignoff } from "./queries";

function SignoffTile({
  pdiId,
  row,
  canWrite,
}: {
  pdiId: string;
  row: PdiSignoffRow;
  canWrite: boolean;
}) {
  const set = useSetPdiSignoff(pdiId);
  const [name, setName] = useState(row.name ?? "");
  const [confirmSign, setConfirmSign] = useState(false);
  const [confirmRevoke, setConfirmRevoke] = useState(false);
  const roleLabel = SIGNOFF_ROLE_LABELS[row.role];

  return (
    <div
      className={cn(
        "rounded-lg border p-3",
        row.signed
          ? "border-emerald-500/40 bg-emerald-500/5"
          : "bg-muted/30",
      )}
    >
      <div className="flex items-center gap-2">
        <span
          className={cn(
            "flex size-8 shrink-0 items-center justify-center rounded-lg",
            row.signed
              ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
              : "bg-muted text-muted-foreground",
          )}
        >
          {row.signed ? (
            <BadgeCheck className="size-4" />
          ) : (
            <CircleUserRound className="size-4" />
          )}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium">
            {SIGNOFF_ROLE_LABELS[row.role]}
          </p>
          <p className="truncate text-xs text-muted-foreground">
            {row.signed
              ? `${row.name ?? row.signedBy ?? "Signed"} · ${fmtDateTime(
                  row.signedAt,
                )}`
              : "Awaiting sign-off"}
          </p>
        </div>
      </div>

      {canWrite && (
        <div className="mt-2 flex items-center gap-2">
          {row.signed ? (
            <Button
              size="sm"
              variant="outline"
              className="h-7 text-xs"
              disabled={set.isPending}
              onClick={() => setConfirmRevoke(true)}
            >
              Revoke
            </Button>
          ) : (
            <>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Name"
                className="h-7 text-xs"
              />
              <Button
                size="sm"
                className="h-7 text-xs"
                disabled={set.isPending}
                onClick={() => setConfirmSign(true)}
              >
                Sign
              </Button>
            </>
          )}
        </div>
      )}

      <ConfirmDialog
        open={confirmSign}
        onOpenChange={setConfirmSign}
        title={<>Sign off as {roleLabel}?</>}
        description={
          <>
            This records {name.trim() ? <strong>{name.trim()}</strong> : "your"} formal
            approval of this inspection as <strong>{roleLabel}</strong>, with a timestamp.
            It counts toward completing the PDI.
          </>
        }
        confirmLabel="Sign off"
        onConfirm={async () => {
          await set.mutateAsync({ role: row.role, signed: true, name: name || null });
        }}
      />
      <ConfirmDialog
        open={confirmRevoke}
        onOpenChange={setConfirmRevoke}
        title={<>Revoke {roleLabel} sign-off?</>}
        description="This removes the recorded approval and reopens the inspection for this role."
        confirmLabel="Revoke"
        onConfirm={async () => {
          await set.mutateAsync({ role: row.role, signed: false });
        }}
      />
    </div>
  );
}

export function PdiSignoff({
  pdiId,
  signoffs,
  signedCount,
  signoffTotal,
  readOnly,
}: {
  pdiId: string;
  signoffs: PdiSignoffRow[];
  signedCount: number;
  signoffTotal: number;
  readOnly?: boolean;
}) {
  const canWrite = useCanWrite("dms") && !readOnly;

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
        <CardTitle className="text-sm">PDI Sign-off</CardTitle>
        <span className="text-xs tabular-nums text-muted-foreground">
          {signedCount}/{signoffTotal} signed
        </span>
      </CardHeader>
      <CardContent className="grid gap-2 sm:grid-cols-2">
        {signoffs.map((row) => (
          <SignoffTile
            key={row.role}
            pdiId={pdiId}
            row={row}
            canWrite={canWrite}
          />
        ))}
      </CardContent>
    </Card>
  );
}
