"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Boxes, Container, Plus, Rows3, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useCanWrite } from "@/components/session-context";
import { cn } from "@/lib/utils";
import { useCreateRack, useDeleteRack } from "@/features/racks/queries";
import {
  useCreateStorageBin,
  useDeleteStorageBin,
} from "@/features/storage-bins/queries";
import { useWarehouseLocations, locationKeys } from "./queries";
import type { LocationRack } from "@/lib/services/locations";

export function WarehouseRacks({ warehouseId }: { warehouseId: string }) {
  const canWrite = useCanWrite("stock");
  const qc = useQueryClient();
  const { data: racks = [], isLoading } = useWarehouseLocations(warehouseId);
  const createRack = useCreateRack();
  const deleteRack = useDeleteRack();
  const createBin = useCreateStorageBin();
  const deleteBin = useDeleteStorageBin();

  const [rackCode, setRackCode] = useState("");
  const [rackName, setRackName] = useState("");
  const [rackAisle, setRackAisle] = useState("");

  const refresh = () =>
    qc.invalidateQueries({ queryKey: locationKeys.warehouse(warehouseId) });

  function addRack() {
    if (!rackCode.trim()) return;
    createRack.mutate(
      {
        code: rackCode.trim(),
        name: rackName.trim() || undefined,
        aisle: rackAisle.trim() || undefined,
        warehouseId,
        disabled: false,
      },
      {
        onSuccess: () => {
          setRackCode("");
          setRackName("");
          setRackAisle("");
          refresh();
        },
      },
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm">Racks &amp; Bins</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {isLoading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : racks.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No racks yet. Add the first one below.
          </p>
        ) : (
          <div className="divide-y rounded-lg border">
            {racks.map((r) => (
              <RackRow
                key={r.id}
                rack={r}
                canWrite={canWrite}
                onAddBin={(code, name) =>
                  createBin.mutate(
                    {
                      code,
                      name: name || undefined,
                      rackId: r.id,
                      disabled: false,
                    },
                    { onSuccess: refresh },
                  )
                }
                addingBin={createBin.isPending}
                onRemoveBin={(id) =>
                  deleteBin.mutate(id, { onSuccess: refresh })
                }
                onRemoveRack={() =>
                  deleteRack.mutate(r.id, { onSuccess: refresh })
                }
              />
            ))}
          </div>
        )}

        {canWrite && (
          <div className="flex flex-wrap items-end gap-2 rounded-lg border bg-muted/30 p-3">
            <div>
              <label className="text-xs text-muted-foreground">Rack code</label>
              <Input
                className="mt-1 w-28 font-mono"
                placeholder="A"
                value={rackCode}
                onChange={(e) => setRackCode(e.target.value)}
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground">Name</label>
              <Input
                className="mt-1 w-40"
                placeholder="Front aisle"
                value={rackName}
                onChange={(e) => setRackName(e.target.value)}
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground">Aisle</label>
              <Input
                className="mt-1 w-28"
                placeholder="Zone"
                value={rackAisle}
                onChange={(e) => setRackAisle(e.target.value)}
              />
            </div>
            <Button
              size="sm"
              disabled={!rackCode.trim() || createRack.isPending}
              onClick={addRack}
            >
              <Rows3 className="size-4" />
              Add rack
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function RackRow({
  rack,
  canWrite,
  onAddBin,
  addingBin,
  onRemoveBin,
  onRemoveRack,
}: {
  rack: LocationRack;
  canWrite: boolean;
  onAddBin: (code: string, name: string) => void;
  addingBin: boolean;
  onRemoveBin: (id: string) => void;
  onRemoveRack: () => void;
}) {
  const [binCode, setBinCode] = useState("");

  return (
    <div className="p-3">
      <div className="flex items-center gap-2">
        <Rows3 className="size-4 text-primary" />
        <span className="font-mono text-sm font-medium">{rack.code}</span>
        {rack.name && (
          <span className="text-sm text-muted-foreground">{rack.name}</span>
        )}
        {rack.aisle && <Badge variant="outline">{rack.aisle}</Badge>}
        <span className="text-xs text-muted-foreground">
          {rack.bins.length} bin{rack.bins.length === 1 ? "" : "s"}
        </span>
        {canWrite && (
          <Button
            variant="ghost"
            size="icon"
            className="ml-auto size-7 text-muted-foreground hover:text-destructive"
            onClick={onRemoveRack}
            title="Remove rack"
          >
            <Trash2 className="size-4" />
          </Button>
        )}
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-1.5 pl-6">
        {rack.bins.map((b) => (
          <span
            key={b.id}
            className={cn(
              "inline-flex items-center gap-1 rounded border bg-card px-2 py-1 text-xs",
              b.disabled && "text-muted-foreground line-through",
            )}
          >
            <Container className="size-3 text-muted-foreground" />
            <span className="font-mono">{b.code}</span>
            {b.itemCount > 0 && (
              <span className="inline-flex items-center gap-0.5 text-muted-foreground">
                <Boxes className="size-3" />
                {b.itemCount}
              </span>
            )}
            {canWrite && (
              <button
                type="button"
                onClick={() => onRemoveBin(b.id)}
                className="ml-0.5 text-muted-foreground hover:text-destructive"
                title="Remove bin"
                disabled={b.itemCount > 0}
              >
                <X className="size-3" />
              </button>
            )}
          </span>
        ))}
        {canWrite && (
          <span className="inline-flex items-center gap-1">
            <Input
              className="h-7 w-28 font-mono text-xs"
              placeholder="+ bin code"
              value={binCode}
              onChange={(e) => setBinCode(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && binCode.trim()) {
                  onAddBin(binCode.trim(), "");
                  setBinCode("");
                }
              }}
            />
            <Button
              variant="ghost"
              size="icon"
              className="size-7"
              disabled={!binCode.trim() || addingBin}
              onClick={() => {
                onAddBin(binCode.trim(), "");
                setBinCode("");
              }}
              title="Add bin"
            >
              <Plus className="size-4" />
            </Button>
          </span>
        )}
      </div>
    </div>
  );
}
