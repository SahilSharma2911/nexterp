"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Boxes, Container, Plus, Rows3, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useCanWrite } from "@/components/session-context";
import { cn } from "@/lib/utils";
import { useCreateRack, useDeleteRack } from "@/features/racks/queries";
import {
  useCreateStorageBin,
  useDeleteStorageBin,
} from "@/features/storage-bins/queries";
import { useWarehouseLocations, locationKeys } from "./queries";
import type { LocationRack } from "@/lib/services/locations";

type DeleteTarget =
  | { kind: "rack"; id: string; label: string }
  | { kind: "bin"; id: string; label: string };

export function WarehouseRacks({ warehouseId }: { warehouseId: string }) {
  const canWrite = useCanWrite("stock");
  const qc = useQueryClient();
  const { data: racks = [], isLoading } = useWarehouseLocations(warehouseId);
  const createRack = useCreateRack();
  const deleteRack = useDeleteRack();
  const createBin = useCreateStorageBin();
  const deleteBin = useDeleteStorageBin();

  const [rackOpen, setRackOpen] = useState(false);
  const [rack, setRack] = useState({ code: "", name: "", aisle: "" });
  const [binFor, setBinFor] = useState<LocationRack | null>(null);
  const [bin, setBin] = useState({ code: "", name: "" });
  const [target, setTarget] = useState<DeleteTarget | null>(null);
  const [delError, setDelError] = useState<string | null>(null);

  const refresh = () =>
    qc.invalidateQueries({ queryKey: locationKeys.warehouse(warehouseId) });

  function submitRack() {
    if (!rack.code.trim()) return;
    createRack.mutate(
      {
        code: rack.code.trim(),
        name: rack.name.trim() || undefined,
        aisle: rack.aisle.trim() || undefined,
        warehouseId,
        disabled: false,
      },
      {
        onSuccess: () => {
          setRack({ code: "", name: "", aisle: "" });
          setRackOpen(false);
          refresh();
        },
      },
    );
  }

  function submitBin() {
    if (!binFor || !bin.code.trim()) return;
    createBin.mutate(
      {
        code: bin.code.trim(),
        name: bin.name.trim() || undefined,
        rackId: binFor.id,
        disabled: false,
      },
      {
        onSuccess: () => {
          setBin({ code: "", name: "" });
          setBinFor(null);
          refresh();
        },
      },
    );
  }

  function runDelete() {
    if (!target) return;
    setDelError(null);
    const opts = {
      onSuccess: () => {
        setTarget(null);
        refresh();
      },
      onError: (e: Error) => setDelError(e.message),
    };
    if (target.kind === "rack") deleteRack.mutate(target.id, opts);
    else deleteBin.mutate(target.id, opts);
  }

  const deleting = deleteRack.isPending || deleteBin.isPending;

  return (
    <Card>
      <CardHeader className="flex items-center justify-between gap-2 space-y-0">
        <CardTitle className="text-sm">Racks &amp; Bins</CardTitle>
        {canWrite && (
          <Button size="sm" onClick={() => setRackOpen(true)}>
            <Plus className="size-4" />
            Add rack
          </Button>
        )}
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : racks.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No racks yet. Use “Add rack” to create the first one.
          </p>
        ) : (
          <div className="divide-y rounded-lg border">
            {racks.map((r) => (
              <div key={r.id} className="p-3">
                <div className="flex items-center gap-2">
                  <Rows3 className="size-4 text-primary" />
                  <span className="font-mono text-sm font-medium">{r.code}</span>
                  {r.name && (
                    <span className="text-sm text-muted-foreground">
                      {r.name}
                    </span>
                  )}
                  {r.aisle && <Badge variant="outline">{r.aisle}</Badge>}
                  <span className="text-xs text-muted-foreground">
                    {r.bins.length} bin{r.bins.length === 1 ? "" : "s"}
                  </span>
                  {canWrite && (
                    <div className="ml-auto flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 text-xs"
                        onClick={() => {
                          setBin({ code: "", name: "" });
                          setBinFor(r);
                        }}
                      >
                        <Container className="size-3.5" />
                        Add bin
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-7 text-muted-foreground hover:text-destructive"
                        title="Delete rack"
                        onClick={() => {
                          setDelError(null);
                          setTarget({
                            kind: "rack",
                            id: r.id,
                            label: r.code,
                          });
                        }}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  )}
                </div>

                {r.bins.length > 0 && (
                  <div className="mt-2 flex flex-wrap items-center gap-1.5 pl-6">
                    {r.bins.map((b) => (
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
                            onClick={() => {
                              setDelError(null);
                              setTarget({
                                kind: "bin",
                                id: b.id,
                                label: b.code,
                              });
                            }}
                            className="ml-0.5 text-muted-foreground hover:text-destructive"
                            title="Delete bin"
                          >
                            <X className="size-3" />
                          </button>
                        )}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </CardContent>

      {/* Add rack modal */}
      <Dialog open={rackOpen} onOpenChange={setRackOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add rack</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3">
            <div>
              <Label className="text-xs">Code</Label>
              <Input
                className="mt-1 font-mono"
                placeholder="A"
                value={rack.code}
                onChange={(e) => setRack((p) => ({ ...p, code: e.target.value }))}
                autoFocus
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs">Name</Label>
                <Input
                  className="mt-1"
                  placeholder="Front aisle"
                  value={rack.name}
                  onChange={(e) =>
                    setRack((p) => ({ ...p, name: e.target.value }))
                  }
                />
              </div>
              <div>
                <Label className="text-xs">Aisle / zone</Label>
                <Input
                  className="mt-1"
                  value={rack.aisle}
                  onChange={(e) =>
                    setRack((p) => ({ ...p, aisle: e.target.value }))
                  }
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRackOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={!rack.code.trim() || createRack.isPending}
              onClick={submitRack}
            >
              {createRack.isPending ? "Adding…" : "Add rack"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Add bin modal */}
      <Dialog open={!!binFor} onOpenChange={(o) => !o && setBinFor(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add bin to {binFor?.code}</DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs">Code</Label>
              <Input
                className="mt-1 font-mono"
                placeholder="A-1-01"
                value={bin.code}
                onChange={(e) => setBin((p) => ({ ...p, code: e.target.value }))}
                autoFocus
              />
            </div>
            <div>
              <Label className="text-xs">Name</Label>
              <Input
                className="mt-1"
                value={bin.name}
                onChange={(e) => setBin((p) => ({ ...p, name: e.target.value }))}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setBinFor(null)}>
              Cancel
            </Button>
            <Button
              disabled={!bin.code.trim() || createBin.isPending}
              onClick={submitBin}
            >
              {createBin.isPending ? "Adding…" : "Add bin"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete confirm (surfaces the in-use message) */}
      <AlertDialog
        open={target !== null}
        onOpenChange={(o) => {
          if (!o) {
            setTarget(null);
            setDelError(null);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Delete {target?.kind} {target?.label}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This can&apos;t be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {delError && (
            <p className="rounded-md border border-red-300 bg-red-50 p-2.5 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">
              {delError}
            </p>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={deleting}
              onClick={(e) => {
                e.preventDefault();
                runDelete();
              }}
            >
              {deleting ? "Deleting…" : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
