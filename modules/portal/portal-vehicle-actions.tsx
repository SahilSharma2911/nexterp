"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  PackageCheck,
  Store,
  ClipboardCheck,
  CheckCircle2,
  Plus,
  Trash2,
} from "lucide-react";
import { api } from "@/lib/axios";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { PortalPdiDialog } from "./portal-pdi-dialog";

type DialogKind = null | "receive" | "allocate" | "pdi" | "deliver";
type Options = {
  warrantyPlans: { id: string; name: string; code: string }[];
  customers: { id: string; customerName: string }[];
  accessories: { id: string; itemCode: string; itemName: string; valuationRate: number }[];
};

export function PortalVehicleActions({
  vehicleId,
  status,
  isDistributor,
  childDealers,
  warrantyPlanId,
}: {
  vehicleId: string;
  status: string;
  isDistributor: boolean;
  childDealers: { id: string; name: string }[];
  warrantyPlanId: string | null;
}) {
  const router = useRouter();
  const [open, setOpen] = useState<DialogKind>(null);
  const [busy, setBusy] = useState(false);

  // shared fields
  const [note, setNote] = useState("");
  const [childId, setChildId] = useState("");
  const [customerId, setCustomerId] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [planId, setPlanId] = useState(warrantyPlanId ?? "");
  const [accessories, setAccessories] = useState<{ itemId: string; qty: number; rate: number }[]>([]);
  const [opts, setOpts] = useState<Options | null>(null);

  // Load deliver options the first time the deliver dialog opens.
  useEffect(() => {
    if (open === "deliver" && !opts) {
      api
        .get<Options>(`/portal/vehicles/${vehicleId}/options`)
        .then((r) => setOpts(r.data))
        .catch(() => toast.error("Couldn't load delivery options"));
    }
  }, [open, opts, vehicleId]);

  const close = () => setOpen(null);
  function reset(k: DialogKind) {
    setNote("");
    setChildId("");
    setCustomerId("");
    setCustomerName("");
    setPlanId(warrantyPlanId ?? "");
    setAccessories([]);
    setOpen(k);
  }

  async function run(url: string, body: unknown, okMsg: string) {
    setBusy(true);
    try {
      await api.post(`/portal/vehicles/${vehicleId}/${url}`, body);
      toast.success(okMsg);
      close();
      router.refresh();
    } catch (e) {
      toast.error(
        (e as { response?: { data?: { message?: string } } })?.response?.data?.message ??
          "Something went wrong",
      );
    } finally {
      setBusy(false);
    }
  }

  // The one primary action for the current stage.
  const atDistributor = status === "AT_DISTRIBUTOR";
  const action =
    status === "IN_TRANSIT" ? (
      <Button onClick={() => reset("receive")}>
        <PackageCheck className="size-4" /> Confirm receipt
      </Button>
    ) : atDistributor && isDistributor ? (
      <Button onClick={() => reset("allocate")}>
        <Store className="size-4" /> Allocate to my dealer
      </Button>
    ) : status === "AT_DEALER" ? (
      <Button onClick={() => reset("pdi")}>
        <ClipboardCheck className="size-4" /> Run PDI
      </Button>
    ) : status === "PDI_DONE" ? (
      <Button onClick={() => reset("deliver")}>
        <CheckCircle2 className="size-4" /> Deliver to customer
      </Button>
    ) : status === "ALLOCATED" ? (
      <span className="text-sm text-muted-foreground">Awaiting dispatch from Seeka.</span>
    ) : null;

  if (!action) return null;

  return (
    <>
      {action}

      {/* Receive */}
      <Dialog open={open === "receive"} onOpenChange={(o) => !o && close()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirm receipt</DialogTitle>
            <DialogDescription>Mark this vehicle as arrived in your warehouse.</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label>Note (optional)</Label>
            <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. received in good condition…" />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={close}>Cancel</Button>
            <Button disabled={busy} onClick={() => run("receive", { note: note || undefined }, "Receipt confirmed")}>
              Confirm receipt
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Allocate to my dealer (distributor) */}
      <Dialog open={open === "allocate"} onOpenChange={(o) => !o && close()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Allocate to my dealer</DialogTitle>
            <DialogDescription>Send this vehicle to one of your dealers — it goes in transit to them.</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label>Dealer</Label>
            <Select value={childId || undefined} onValueChange={setChildId}>
              <SelectTrigger className="w-full"><SelectValue placeholder="Select a dealer…" /></SelectTrigger>
              <SelectContent>
                {childDealers.map((d) => (
                  <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            {childDealers.length === 0 && (
              <p className="text-xs text-amber-600">You have no dealers yet — add one under your network first.</p>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={close}>Cancel</Button>
            <Button disabled={busy || !childId} onClick={() => run("allocate-to-dealer", { dealerId: childId }, "Allocated — in transit to your dealer")}>
              Allocate to dealer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* PDI — rich categorised inspection (own component). */}
      <PortalPdiDialog vehicleId={vehicleId} open={open === "pdi"} onClose={close} />

      {/* Deliver */}
      <Dialog open={open === "deliver"} onOpenChange={(o) => !o && close()}>
        <DialogContent className="max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Deliver to customer</DialogTitle>
            <DialogDescription>Record the buyer and hand over. A warranty plan is required.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>Customer (existing)</Label>
              <Select
                value={customerId || undefined}
                onValueChange={(v) => {
                  setCustomerId(v);
                  const c = opts?.customers.find((o) => o.id === v);
                  if (c) setCustomerName(c.customerName);
                }}
              >
                <SelectTrigger className="w-full"><SelectValue placeholder="Optional — link a customer" /></SelectTrigger>
                <SelectContent>
                  {(opts?.customers ?? []).map((c) => (
                    <SelectItem key={c.id} value={c.id}>{c.customerName}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Customer name</Label>
              <Input value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="Buyer name" />
            </div>
            <div className="space-y-1.5">
              <Label>Warranty plan</Label>
              <Select value={planId || undefined} onValueChange={setPlanId}>
                <SelectTrigger className="w-full"><SelectValue placeholder="Select a warranty plan…" /></SelectTrigger>
                <SelectContent>
                  {(opts?.warrantyPlans ?? []).map((p) => (
                    <SelectItem key={p.id} value={p.id}>{p.name} · {p.code}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">Required — issues the warranty certificate on hand-over.</p>
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Accessories (optional)</Label>
                <Button type="button" variant="outline" size="sm" onClick={() => setAccessories((a) => [...a, { itemId: "", qty: 1, rate: 0 }])}>
                  <Plus className="size-4" /> Add
                </Button>
              </div>
              {accessories.map((row, i) => (
                <div key={i} className="flex items-center gap-2">
                  <Select
                    value={row.itemId || undefined}
                    onValueChange={(val) =>
                      setAccessories((arr) => arr.map((x, j) => {
                        if (j !== i) return x;
                        const o = opts?.accessories.find((a) => a.id === val);
                        return { ...x, itemId: val, rate: x.rate || o?.valuationRate || 0 };
                      }))
                    }
                  >
                    <SelectTrigger className="flex-1"><SelectValue placeholder="Item…" /></SelectTrigger>
                    <SelectContent>
                      {(opts?.accessories ?? []).map((o) => (
                        <SelectItem key={o.id} value={o.id}>{o.itemCode} — {o.itemName}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Input type="number" min="0" className="w-16" value={row.qty} onChange={(e) => setAccessories((arr) => arr.map((x, j) => (j === i ? { ...x, qty: Number(e.target.value) || 0 } : x)))} />
                  <Input type="number" min="0" className="w-24" value={row.rate} onChange={(e) => setAccessories((arr) => arr.map((x, j) => (j === i ? { ...x, rate: Number(e.target.value) || 0 } : x)))} />
                  <Button type="button" variant="ghost" size="icon" className="size-8" onClick={() => setAccessories((arr) => arr.filter((_, j) => j !== i))}>
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              ))}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={close}>Cancel</Button>
            <Button
              disabled={busy || !customerName.trim() || !planId}
              onClick={() =>
                run(
                  "deliver",
                  {
                    customerId: customerId || null,
                    customerName,
                    warrantyPlanId: planId,
                    accessories: accessories.filter((a) => a.itemId),
                    note: note || undefined,
                  },
                  "Delivered to customer",
                )
              }
            >
              Deliver
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
