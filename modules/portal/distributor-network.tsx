"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus, Store, Trash2, PackagePlus } from "lucide-react";
import { api } from "@/lib/axios";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Combobox } from "@/components/ui/combobox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type Child = {
  id: string;
  code: string;
  name: string;
  city: string | null;
  warehouseId: string | null;
  itemsHeld: number;
};
type StockItem = {
  itemId: string;
  itemCode: string;
  itemName: string;
  uom: string;
  qty: number;
};
type ReqLine = {
  itemId: string;
  itemName: string;
  uom: string;
  requestedQty: number;
  fulfilledQty: number;
  outstanding: number;
};
type DealerRequest = {
  id: string;
  name: string;
  status: string;
  dealerId: string;
  dealerName: string;
  createdAt: string;
  lines: ReqLine[];
};
type Vehicle = {
  id: string;
  vin: string;
  model: string;
  variant: string | null;
  color: string | null;
  status: string;
};

export function DistributorNetwork({
  dealers,
  ownStock,
  requests,
  vehicles,
}: {
  dealers: Child[];
  ownStock: StockItem[];
  requests: DealerRequest[];
  vehicles: Vehicle[];
}) {
  const router = useRouter();
  const [openFor, setOpenFor] = useState<Child | null>(null);
  const [lines, setLines] = useState<{ itemId: string; qty: number }[]>([
    { itemId: "", qty: 1 },
  ]);
  const [remarks, setRemarks] = useState("");
  const [busy, setBusy] = useState(false);
  const [fulfilling, setFulfilling] = useState<string | null>(null);
  const [vehDealer, setVehDealer] = useState<Record<string, string>>({});
  const [allocatingVeh, setAllocatingVeh] = useState<string | null>(null);

  async function allocateVehicle(v: Vehicle) {
    const dealerId = vehDealer[v.id];
    if (!dealerId) {
      toast.error("Pick a dealer first");
      return;
    }
    setAllocatingVeh(v.id);
    try {
      await api.post("/portal/distributor/allocate-vehicle", {
        vehicleId: v.id,
        dealerId,
      });
      toast.success(`${v.vin} allocated to ${dealers.find((d) => d.id === dealerId)?.name}`);
      router.refresh();
    } catch (e) {
      toast.error(
        (e as { response?: { data?: { message?: string } } })?.response?.data
          ?.message ?? "Allocation failed",
      );
    } finally {
      setAllocatingVeh(null);
    }
  }

  async function fulfil(req: DealerRequest) {
    setFulfilling(req.id);
    try {
      await api.post("/portal/distributor/fulfil", { requestId: req.id });
      toast.success(`Fulfilled ${req.name} for ${req.dealerName}`);
      router.refresh();
    } catch (e) {
      toast.error(
        (e as { response?: { data?: { message?: string } } })?.response?.data
          ?.message ?? "Could not fulfil — check your stock",
      );
    } finally {
      setFulfilling(null);
    }
  }

  const start = (d: Child) => {
    setLines([{ itemId: "", qty: 1 }]);
    setRemarks("");
    setOpenFor(d);
  };

  async function submit() {
    const valid = lines.filter((l) => l.itemId && l.qty > 0);
    if (!valid.length) {
      toast.error("Add at least one item with a quantity");
      return;
    }
    setBusy(true);
    try {
      await api.post("/portal/distributor/allocate", {
        dealerId: openFor?.id,
        lines: valid,
        remarks: remarks || undefined,
      });
      toast.success(`Stock allocated to ${openFor?.name}`);
      setOpenFor(null);
      router.refresh();
    } catch (e) {
      toast.error(
        (e as { response?: { data?: { message?: string } } })?.response?.data
          ?.message ?? "Allocation failed",
      );
    } finally {
      setBusy(false);
    }
  }

  const noStock = ownStock.length === 0;

  return (
    <>
      {noStock && (
        <p className="mb-4 rounded-md border border-dashed px-3 py-2 text-xs text-muted-foreground">
          Your distribution store is empty — request stock from Seeka first, then
          allocate it to your dealers here.
        </p>
      )}

      {/* Open requests from your dealers */}
      {requests.length > 0 && (
        <div className="mb-6 space-y-2">
          <h2 className="text-sm font-semibold">
            Dealer requests
            <span className="ml-1.5 font-normal text-muted-foreground">
              · {requests.length} open
            </span>
          </h2>
          <div className="space-y-2">
            {requests.map((req) => (
              <Card key={req.id}>
                <CardContent className="flex flex-wrap items-center justify-between gap-3 p-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-sm font-medium">
                      <span className="font-mono text-xs text-primary">{req.name}</span>
                      <span className="text-muted-foreground">·</span>
                      <span>{req.dealerName}</span>
                    </div>
                    <div className="mt-0.5 text-xs text-muted-foreground">
                      {req.lines
                        .filter((l) => l.outstanding > 0)
                        .map((l) => `${l.itemName} ×${l.outstanding}`)
                        .join(", ") || "Nothing outstanding"}
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={fulfilling === req.id || noStock}
                    onClick={() => fulfil(req)}
                  >
                    {fulfilling === req.id ? "Fulfilling…" : "Fulfil from my stock"}
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* Your vehicles — allocate a VIN unit to a dealer */}
      {vehicles.length > 0 && (
        <div className="mb-6 space-y-2">
          <h2 className="text-sm font-semibold">
            Your vehicles
            <span className="ml-1.5 font-normal text-muted-foreground">
              · {vehicles.length} to allocate
            </span>
          </h2>
          <div className="space-y-2">
            {vehicles.map((v) => (
              <Card key={v.id}>
                <CardContent className="flex flex-wrap items-center justify-between gap-3 p-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-sm font-medium">
                      <span className="font-mono text-xs">{v.vin}</span>
                      <span className="text-muted-foreground">·</span>
                      <span>
                        {v.model}
                        {v.variant ? ` ${v.variant}` : ""}
                      </span>
                      {v.color && (
                        <span className="text-xs text-muted-foreground">({v.color})</span>
                      )}
                    </div>
                    <div className="mt-0.5 text-xs text-muted-foreground">
                      Status: {v.status === "IN_SERVICE" ? "In service" : v.status}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Combobox
                      className="w-44"
                      options={dealers.map((d) => ({ value: d.id, label: d.name }))}
                      value={vehDealer[v.id] ?? ""}
                      onChange={(val) =>
                        setVehDealer((m) => ({ ...m, [v.id]: val }))
                      }
                      placeholder="Allocate to…"
                      searchPlaceholder="Dealer…"
                    />
                    <Button
                      size="sm"
                      disabled={allocatingVeh === v.id || !vehDealer[v.id]}
                      onClick={() => allocateVehicle(v)}
                    >
                      {allocatingVeh === v.id ? "…" : "Allocate"}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {dealers.length === 0 ? (
          <p className="rounded-xl border border-dashed p-6 text-sm text-muted-foreground sm:col-span-2 lg:col-span-3">
            No dealers under your distribution yet.
          </p>
        ) : (
          dealers.map((d) => (
            <Card key={d.id}>
              <CardContent className="space-y-3 p-4">
                <Link
                  href={`/portal/network/${d.id}`}
                  className="group flex items-start gap-2.5"
                >
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <Store className="size-4.5" />
                  </span>
                  <div className="min-w-0">
                    <div className="truncate font-semibold group-hover:text-primary group-hover:underline">
                      {d.name}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {d.code}
                      {d.city ? ` · ${d.city}` : ""}
                    </div>
                  </div>
                </Link>
                <div className="text-xs text-muted-foreground">
                  {d.itemsHeld} item{d.itemsHeld === 1 ? "" : "s"} in their stock
                </div>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    className="flex-1"
                    asChild
                  >
                    <Link href={`/portal/network/${d.id}`}>View</Link>
                  </Button>
                  <Button
                    size="sm"
                    className="flex-1"
                    disabled={noStock || !d.warehouseId}
                    onClick={() => start(d)}
                  >
                    <PackagePlus className="size-4" /> Allocate
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>

      <Dialog open={!!openFor} onOpenChange={(o) => !o && setOpenFor(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Allocate stock to {openFor?.name}</DialogTitle>
            <DialogDescription>
              Moves stock from your distribution store into {openFor?.name}&apos;s
              warehouse.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            {lines.map((l, i) => {
              const picked = ownStock.find((s) => s.itemId === l.itemId);
              return (
                <div key={i} className="flex items-start gap-2">
                  <div className="flex-1">
                    <Combobox
                      className="w-full"
                      options={ownStock.map((s) => ({
                        value: s.itemId,
                        label: `${s.itemName} · ${s.qty} ${s.uom} available`,
                      }))}
                      value={l.itemId}
                      onChange={(v) =>
                        setLines((a) => a.map((x, j) => (j === i ? { ...x, itemId: v } : x)))
                      }
                      placeholder="Pick an item…"
                      searchPlaceholder="Search your stock…"
                    />
                    {picked && l.qty > picked.qty && (
                      <p className="mt-0.5 text-[11px] text-amber-600">
                        Only {picked.qty} {picked.uom} available
                      </p>
                    )}
                  </div>
                  <Input
                    type="number"
                    min="1"
                    className="w-20"
                    value={l.qty}
                    onChange={(e) =>
                      setLines((a) =>
                        a.map((x, j) =>
                          j === i ? { ...x, qty: Number(e.target.value) || 0 } : x,
                        ),
                      )
                    }
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-9 shrink-0"
                    onClick={() => setLines((a) => a.filter((_, j) => j !== i))}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              );
            })}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setLines((a) => [...a, { itemId: "", qty: 1 }])}
            >
              <Plus className="size-4" /> Add item
            </Button>
            <Input
              placeholder="Remarks (optional)"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpenFor(null)}>
              Cancel
            </Button>
            <Button disabled={busy} onClick={submit}>
              {busy ? "Allocating…" : "Allocate"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
