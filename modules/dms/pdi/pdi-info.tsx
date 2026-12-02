"use client";

import { useState } from "react";
import { Activity, Pencil } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useCanWrite } from "@/components/session-context";
import { fmtDateTime } from "@/lib/format";
import type { PdiActivityRow, PdiDetail } from "./schema";
import { useUpdatePdiDetails } from "./queries";

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 py-1.5 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right font-medium">{value || "—"}</span>
    </div>
  );
}

export function PdiDetailsCard({
  pdi,
  readOnly,
}: {
  pdi: PdiDetail;
  readOnly?: boolean;
}) {
  const canWrite = useCanWrite("dms") && !readOnly;
  const update = useUpdatePdiDetails(pdi.id);
  const [editing, setEditing] = useState(false);
  const [inspector, setInspector] = useState(pdi.inspector ?? "");
  const [location, setLocation] = useState(pdi.location ?? "");
  const [odometer, setOdometer] = useState(
    pdi.odometer != null ? String(pdi.odometer) : "",
  );
  const [scheduledAt, setScheduledAt] = useState(
    pdi.scheduledAt ? pdi.scheduledAt.slice(0, 16) : "",
  );
  const [remarks, setRemarks] = useState(pdi.remarks ?? "");

  async function save() {
    await update.mutateAsync({
      inspector: inspector || null,
      location: location || null,
      odometer: odometer ? Number(odometer) : null,
      scheduledAt: scheduledAt || null,
      remarks: remarks || null,
    });
    setEditing(false);
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
        <CardTitle className="text-sm">Inspection Details</CardTitle>
        {canWrite && !editing && (
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs"
            onClick={() => setEditing(true)}
          >
            <Pencil className="size-3.5" />
            Edit
          </Button>
        )}
      </CardHeader>
      <CardContent>
        {editing ? (
          <div className="grid gap-3">
            <div className="grid gap-1">
              <label className="text-xs text-muted-foreground">Inspector</label>
              <Input
                value={inspector}
                onChange={(e) => setInspector(e.target.value)}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-1">
                <label className="text-xs text-muted-foreground">
                  Bay / location
                </label>
                <Input
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                />
              </div>
              <div className="grid gap-1">
                <label className="text-xs text-muted-foreground">
                  Odometer
                </label>
                <Input
                  type="number"
                  value={odometer}
                  onChange={(e) => setOdometer(e.target.value)}
                />
              </div>
            </div>
            <div className="grid gap-1">
              <label className="text-xs text-muted-foreground">
                Scheduled for
              </label>
              <Input
                type="datetime-local"
                value={scheduledAt}
                onChange={(e) => setScheduledAt(e.target.value)}
              />
            </div>
            <div className="grid gap-1">
              <label className="text-xs text-muted-foreground">Remarks</label>
              <Textarea
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                rows={2}
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => setEditing(false)}
              >
                Cancel
              </Button>
              <Button size="sm" onClick={save} disabled={update.isPending}>
                {update.isPending ? "Saving…" : "Save"}
              </Button>
            </div>
          </div>
        ) : (
          <div className="divide-y">
            <Row label="Inspector" value={pdi.inspector} />
            <Row label="Bay / location" value={pdi.location} />
            <Row
              label="Odometer"
              value={pdi.odometer != null ? `${pdi.odometer} km` : null}
            />
            <Row
              label="Scheduled"
              value={pdi.scheduledAt ? fmtDateTime(pdi.scheduledAt) : null}
            />
            <Row
              label="Started"
              value={pdi.startedAt ? fmtDateTime(pdi.startedAt) : null}
            />
            <Row
              label="Completed"
              value={pdi.completedAt ? fmtDateTime(pdi.completedAt) : null}
            />
            {pdi.remarks && <Row label="Remarks" value={pdi.remarks} />}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function PdiActivity({ activity }: { activity: PdiActivityRow[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-sm">
          <Activity className="size-4 text-muted-foreground" />
          Activity Log
        </CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        {activity.length === 0 ? (
          <p className="p-4 text-sm text-muted-foreground">No activity yet.</p>
        ) : (
          <ul className="divide-y">
            {activity.map((e) => (
              <li key={e.id} className="px-4 py-2.5 text-sm">
                <p>{e.message}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {e.byUser ? `${e.byUser} · ` : ""}
                  {fmtDateTime(e.at)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
