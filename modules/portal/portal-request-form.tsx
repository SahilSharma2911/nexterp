"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import { api } from "@/lib/axios";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { TileSelect } from "@/components/tile-select";

type ItemOpt = { id: string; label: string; uom: string };
type Line = { itemId: string; qty: string };

// Mirror the <Input> component so native selects match text inputs (incl. the
// subtle dark-mode fill).
const SELECT_CLS =
  "h-8 w-full min-w-0 rounded-lg border border-input bg-muted/60 px-2.5 py-1 text-base outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 md:text-sm dark:bg-input/30";

export function PortalRequestForm({
  items,
  preselectId,
}: {
  items: ItemOpt[];
  preselectId?: string;
}) {
  const router = useRouter();
  const [lines, setLines] = useState<Line[]>([
    { itemId: preselectId && items.some((i) => i.id === preselectId) ? preselectId : "", qty: "" },
  ]);
  const [priority, setPriority] = useState("NORMAL");
  const [requiredBy, setRequiredBy] = useState("");
  const [purpose, setPurpose] = useState("");
  const [remarks, setRemarks] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const uomFor = (id: string) => items.find((i) => i.id === id)?.uom ?? "";

  function setLine(i: number, patch: Partial<Line>) {
    setLines((ls) => ls.map((l, idx) => (idx === i ? { ...l, ...patch } : l)));
  }
  function addLine() {
    setLines((ls) => [...ls, { itemId: "", qty: "" }]);
  }
  function removeLine(i: number) {
    setLines((ls) => (ls.length === 1 ? ls : ls.filter((_, idx) => idx !== i)));
  }

  async function submit() {
    const payloadLines = lines
      .filter((l) => l.itemId && Number(l.qty) > 0)
      .map((l) => ({ itemId: l.itemId, qty: Number(l.qty) }));
    if (payloadLines.length === 0) {
      toast.error("Add at least one item with a quantity");
      return;
    }
    setSubmitting(true);
    try {
      await api.post("/portal/requests", {
        lines: payloadLines,
        priority,
        requiredBy: requiredBy || null,
        purpose: purpose || undefined,
        remarks: remarks || undefined,
      });
      toast.success("Request raised — Seeka Motors will review it");
      router.push("/portal/requests");
    } catch (e: unknown) {
      const msg =
        (e as { response?: { data?: { message?: string } } })?.response?.data?.message ??
        "Could not raise the request";
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Items</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {lines.map((l, i) => (
            <div key={i} className="flex items-end gap-2">
              <div className="flex-1">
                {i === 0 && <label className="mb-1 block text-xs text-muted-foreground">Item</label>}
                <select
                  className={SELECT_CLS}
                  value={l.itemId}
                  onChange={(e) => setLine(i, { itemId: e.target.value })}
                >
                  <option value="">Select an item…</option>
                  {items.map((it) => (
                    <option key={it.id} value={it.id}>
                      {it.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="w-28">
                {i === 0 && <label className="mb-1 block text-xs text-muted-foreground">Qty</label>}
                <Input
                  type="number"
                  min="0"
                  step="any"
                  placeholder={uomFor(l.itemId) || "Qty"}
                  value={l.qty}
                  onChange={(e) => setLine(i, { qty: e.target.value })}
                />
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="shrink-0 text-muted-foreground"
                onClick={() => removeLine(i)}
                disabled={lines.length === 1}
              >
                <Trash2 className="size-4" />
              </Button>
            </div>
          ))}
          <Button type="button" variant="outline" size="sm" onClick={addLine}>
            <Plus className="size-4" /> Add item
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Details</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-1.5 sm:col-span-2">
            <label className="text-xs text-muted-foreground">Priority</label>
            <TileSelect
              value={priority}
              onChange={setPriority}
              columns={4}
              options={[
                { value: "LOW", label: "Low", description: "Can wait" },
                { value: "NORMAL", label: "Normal", description: "Standard turnaround" },
                { value: "HIGH", label: "High", description: "Needed soon" },
                { value: "URGENT", label: "Urgent", description: "Rush — top of queue" },
              ]}
            />
          </div>
          <div className="grid gap-1.5 sm:col-span-2">
            <label className="text-xs text-muted-foreground">Needed by (optional)</label>
            <Input type="date" value={requiredBy} onChange={(e) => setRequiredBy(e.target.value)} />
          </div>
          <div className="grid gap-1.5 sm:col-span-2">
            <label className="text-xs text-muted-foreground">Purpose (optional)</label>
            <Input
              placeholder="e.g. showroom demo units, service replacements"
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
            />
          </div>
          <div className="grid gap-1.5 sm:col-span-2">
            <label className="text-xs text-muted-foreground">Remarks (optional)</label>
            <Input value={remarks} onChange={(e) => setRemarks(e.target.value)} />
          </div>
        </CardContent>
      </Card>

      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={() => router.push("/portal/requests")}>
          Cancel
        </Button>
        <Button type="button" onClick={submit} disabled={submitting}>
          {submitting ? "Submitting…" : "Submit request"}
        </Button>
      </div>
    </div>
  );
}
