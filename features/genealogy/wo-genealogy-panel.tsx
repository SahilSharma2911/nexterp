"use client";

import { useState } from "react";
import { Camera, GitBranch, Plus, Trash2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BarcodeCameraScanner } from "@/components/barcode-scanner";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useCanWrite } from "@/components/session-context";
import { useWorkOrderGenealogy, useRecordGenealogy } from "./queries";

type Component = { id: string; code: string; name: string };

export function WorkOrderGenealogyPanel({
  workOrderId,
  components,
}: {
  workOrderId: string;
  components: Component[];
}) {
  const canWrite = useCanWrite("manufacturing");
  const { data: units = [] } = useWorkOrderGenealogy(workOrderId);
  const record = useRecordGenealogy(workOrderId);

  const [vin, setVin] = useState("");
  const [rows, setRows] = useState<{ itemId: string; serial: string }[]>([
    { itemId: components[0]?.id ?? "", serial: "" },
  ]);
  // Which field a camera scan should fill: "vin" or a component row index.
  const [scanTarget, setScanTarget] = useState<null | "vin" | number>(null);

  function submit() {
    const cleaned = rows
      .map((r) => ({ itemId: r.itemId, serial: r.serial.trim() }))
      .filter((r) => r.itemId && r.serial);
    if (!vin.trim() || cleaned.length === 0) return;
    record.mutate(
      { finishedSerial: vin.trim(), components: cleaned },
      {
        onSuccess: () => {
          setVin("");
          setRows([{ itemId: components[0]?.id ?? "", serial: "" }]);
        },
      },
    );
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
        <CardTitle className="flex items-center gap-2 text-sm">
          <GitBranch className="size-4 text-muted-foreground" />
          Serial genealogy{units.length ? ` (${units.length})` : ""}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {units.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No finished units recorded yet. Capture a VIN and the component
            serials installed into it.
          </p>
        ) : (
          <ul className="space-y-3">
            {units.map((u) => (
              <li key={u.finishedSerial} className="rounded-lg border">
                <div className="border-b bg-muted/40 px-3 py-2 text-sm font-medium">
                  <span className="font-mono">{u.finishedSerial}</span>
                </div>
                <ul className="divide-y text-sm">
                  {u.components.map((c) => (
                    <li
                      key={c.id}
                      className="flex items-center justify-between gap-2 px-3 py-2"
                    >
                      <span>
                        <span className="font-mono text-xs text-muted-foreground">
                          {c.componentItemCode}
                        </span>{" "}
                        {c.componentItemName}
                      </span>
                      <span className="font-mono text-xs">
                        {c.componentSerial}
                      </span>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        )}

        {canWrite && (
          <div className="space-y-3 rounded-lg border bg-muted/30 p-3">
            <div>
              <Label className="text-xs">Finished unit VIN / serial</Label>
              <div className="mt-1 flex gap-2">
                <Input
                  value={vin}
                  onChange={(e) => setVin(e.target.value)}
                  placeholder="e.g. SEEKA-VIN-001"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  title="Scan VIN"
                  onClick={() => setScanTarget("vin")}
                >
                  <Camera className="size-4" />
                </Button>
              </div>
            </div>
            <div className="space-y-2">
              <Label className="text-xs">Installed components</Label>
              {rows.map((r, i) => (
                <div key={i} className="flex items-center gap-2">
                  <Select
                    value={r.itemId || undefined}
                    onValueChange={(v) =>
                      setRows((arr) =>
                        arr.map((x, j) => (j === i ? { ...x, itemId: v } : x)),
                      )
                    }
                  >
                    <SelectTrigger className="flex-1">
                      <SelectValue placeholder="Component…" />
                    </SelectTrigger>
                    <SelectContent>
                      {components.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.code} — {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Input
                    className="w-40"
                    value={r.serial}
                    onChange={(e) =>
                      setRows((arr) =>
                        arr.map((x, j) =>
                          j === i ? { ...x, serial: e.target.value } : x,
                        ),
                      )
                    }
                    placeholder="Serial no."
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="size-8 shrink-0"
                    title="Scan component serial"
                    onClick={() => setScanTarget(i)}
                  >
                    <Camera className="size-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-8"
                    onClick={() =>
                      setRows((arr) =>
                        arr.length > 1 ? arr.filter((_, j) => j !== i) : arr,
                      )
                    }
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              ))}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  setRows((arr) => [
                    ...arr,
                    { itemId: components[0]?.id ?? "", serial: "" },
                  ])
                }
              >
                <Plus className="size-4" />
                Add component
              </Button>
            </div>
            <Button
              size="sm"
              disabled={!vin.trim() || record.isPending}
              onClick={submit}
            >
              Record genealogy
            </Button>

            {scanTarget !== null && (
              <div className="mt-2">
                <BarcodeCameraScanner
                  title={
                    scanTarget === "vin"
                      ? "Scan the vehicle VIN"
                      : "Scan the component serial"
                  }
                  onClose={() => setScanTarget(null)}
                  onDetected={(code) => {
                    if (scanTarget === "vin") setVin(code);
                    else
                      setRows((arr) =>
                        arr.map((x, j) =>
                          j === scanTarget ? { ...x, serial: code } : x,
                        ),
                      );
                    setScanTarget(null);
                  }}
                />
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
