"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus, Trash2, Car, Wrench, Package } from "lucide-react";
import { api } from "@/lib/axios";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { TileSelect } from "@/components/tile-select";
import { Combobox } from "@/components/ui/combobox";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { fmtMoney } from "@/lib/format";

export type PortalItemOpt = {
  id: string;
  code: string;
  name: string;
  uom: string;
  onHand: number;
  rate: number;
  imageUrl: string | null;
};

export type PortalCatalog = {
  product: PortalItemOpt[];
  spare: PortalItemOpt[];
  accessory: PortalItemOpt[];
};

// What the dealer already holds / has on the way, keyed by itemId.
export type DealerPositions = Record<string, { held: number; onOrder: number }>;

type CatKey = keyof PortalCatalog;
type Line = { itemId: string; qty: string };

const CATS: {
  key: CatKey;
  label: string;
  icon: typeof Car;
  blurb: string;
  noun: string;
}[] = [
  {
    key: "product",
    label: "Finished Products",
    icon: Car,
    blurb: "Complete, ready-to-sell EVs for your showroom.",
    noun: "vehicle",
  },
  {
    key: "spare",
    label: "Spare Parts",
    icon: Wrench,
    blurb: "Replaceable parts for service and repairs.",
    noun: "part",
  },
  {
    key: "accessory",
    label: "Accessories",
    icon: Package,
    blurb: "Add-ons — helmets, chargers, mats and more.",
    noun: "accessory",
  },
];

export function PortalRequestForm({
  catalog,
  positions = {},
  preselectId,
}: {
  catalog: PortalCatalog;
  positions?: DealerPositions;
  preselectId?: string;
}) {
  const router = useRouter();

  // Which catalogue does a preselected item belong to? Open that tab with the
  // item already added, so "Request this part/product" lands ready to submit.
  const preselectCat = useMemo<CatKey | null>(() => {
    for (const c of CATS)
      if (preselectId && catalog[c.key].some((i) => i.id === preselectId)) return c.key;
    return null;
  }, [catalog, preselectId]);

  const [tab, setTab] = useState<CatKey>(preselectCat ?? "product");
  // Separate line-sets per catalogue so parts, accessories and vehicles never
  // get mixed up in one picker.
  const [linesByCat, setLinesByCat] = useState<Record<CatKey, Line[]>>(() => ({
    product:
      preselectCat === "product"
        ? [{ itemId: preselectId!, qty: "" }]
        : [{ itemId: "", qty: "" }],
    spare:
      preselectCat === "spare"
        ? [{ itemId: preselectId!, qty: "" }]
        : [{ itemId: "", qty: "" }],
    accessory:
      preselectCat === "accessory"
        ? [{ itemId: preselectId!, qty: "" }]
        : [{ itemId: "", qty: "" }],
  }));

  const [priority, setPriority] = useState("NORMAL");
  const [requiredBy, setRequiredBy] = useState("");
  const [purpose, setPurpose] = useState("");
  const [remarks, setRemarks] = useState("");
  const [submitting, setSubmitting] = useState(false);

  function setLine(cat: CatKey, i: number, patch: Partial<Line>) {
    setLinesByCat((m) => ({
      ...m,
      [cat]: m[cat].map((l, idx) => (idx === i ? { ...l, ...patch } : l)),
    }));
  }
  function addLine(cat: CatKey) {
    setLinesByCat((m) => ({ ...m, [cat]: [...m[cat], { itemId: "", qty: "" }] }));
  }
  function removeLine(cat: CatKey, i: number) {
    setLinesByCat((m) => ({
      ...m,
      [cat]: m[cat].length === 1 ? m[cat] : m[cat].filter((_, idx) => idx !== i),
    }));
  }

  // How many valid lines each tab holds — shown as a badge so the dealer can
  // see at a glance what's in the other catalogues.
  const countFor = (cat: CatKey) =>
    linesByCat[cat].filter((l) => l.itemId && Number(l.qty) > 0).length;

  async function submit() {
    const payloadLines = (Object.keys(linesByCat) as CatKey[])
      .flatMap((cat) => linesByCat[cat])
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

  const totalLines = (Object.keys(linesByCat) as CatKey[]).reduce(
    (s, c) => s + countFor(c),
    0,
  );

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">What do you need?</CardTitle>
        </CardHeader>
        <CardContent>
          <Tabs value={tab} onValueChange={(v) => setTab(v as CatKey)}>
            <TabsList className="w-full justify-start">
              {CATS.map((c) => {
                const n = countFor(c.key);
                return (
                  <TabsTrigger key={c.key} value={c.key}>
                    <c.icon className="size-4" />
                    {c.label}
                    {n > 0 && (
                      <span className="ml-1 rounded-full bg-primary/15 px-1.5 text-[11px] font-semibold text-primary">
                        {n}
                      </span>
                    )}
                  </TabsTrigger>
                );
              })}
            </TabsList>

            {CATS.map((c) => {
              const opts = catalog[c.key];
              const lines = linesByCat[c.key];
              const optFor = (id: string) => opts.find((o) => o.id === id);
              return (
                <TabsContent key={c.key} value={c.key} className="space-y-3">
                  <p className="text-xs text-muted-foreground">{c.blurb}</p>
                  {opts.length === 0 ? (
                    <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                      No {c.label.toLowerCase()} in the catalogue yet.
                    </p>
                  ) : (
                    <>
                      {lines.map((l, i) => {
                        const opt = optFor(l.itemId);
                        return (
                          <div key={i} className="flex items-end gap-2">
                            <div className="flex-1">
                              {i === 0 && (
                                <label className="mb-1 block text-xs text-muted-foreground">
                                  {c.label}
                                </label>
                              )}
                              <Combobox
                                options={opts.map((o) => ({
                                  value: o.id,
                                  label:
                                    `${o.name} (${o.code})` +
                                    (o.onHand > 0
                                      ? ` · ${o.onHand} in stock`
                                      : " · out of stock"),
                                }))}
                                value={l.itemId}
                                onChange={(v) => setLine(c.key, i, { itemId: v })}
                                placeholder={`Select a ${c.noun}…`}
                                searchPlaceholder={`Search ${c.label.toLowerCase()}…`}
                              />
                              {opt && (
                                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px]">
                                  <span className="text-muted-foreground">
                                    {fmtMoney(opt.rate)}
                                  </span>
                                  <span className="text-muted-foreground">·</span>
                                  {opt.onHand > 0 ? (
                                    <span className="text-emerald-600 dark:text-emerald-400">
                                      {opt.onHand} {opt.uom} at Seeka
                                    </span>
                                  ) : (
                                    <span className="text-amber-600 dark:text-amber-400">
                                      out of stock — can still request
                                    </span>
                                  )}
                                  {(positions[opt.id]?.held ?? 0) > 0 && (
                                    <span className="rounded bg-blue-500/10 px-1.5 py-px font-medium text-blue-600 dark:text-blue-400">
                                      You hold {positions[opt.id].held} {opt.uom}
                                    </span>
                                  )}
                                  {(positions[opt.id]?.onOrder ?? 0) > 0 && (
                                    <span className="rounded bg-amber-500/10 px-1.5 py-px font-medium text-amber-600 dark:text-amber-400">
                                      {positions[opt.id].onOrder} {opt.uom} on the way
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                            <div className="w-28">
                              {i === 0 && (
                                <label className="mb-1 block text-xs text-muted-foreground">
                                  Qty
                                </label>
                              )}
                              <Input
                                type="number"
                                min="0"
                                step="any"
                                placeholder={optFor(l.itemId)?.uom || "Qty"}
                                value={l.qty}
                                onChange={(e) => setLine(c.key, i, { qty: e.target.value })}
                              />
                            </div>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="shrink-0 text-muted-foreground"
                              onClick={() => removeLine(c.key, i)}
                              disabled={lines.length === 1}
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
                        onClick={() => addLine(c.key)}
                      >
                        <Plus className="size-4" /> Add {c.noun}
                      </Button>
                    </>
                  )}
                </TabsContent>
              );
            })}
          </Tabs>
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

      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          {totalLines === 0
            ? "Add items from any tab above."
            : `${totalLines} item${totalLines === 1 ? "" : "s"} across all tabs`}
        </p>
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={() => router.push("/portal/requests")}>
            Cancel
          </Button>
          <Button type="button" onClick={submit} disabled={submitting}>
            {submitting ? "Submitting…" : "Submit request"}
          </Button>
        </div>
      </div>
    </div>
  );
}
