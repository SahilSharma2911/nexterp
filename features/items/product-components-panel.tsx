"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Plus, Trash2, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/axios";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Combobox } from "@/components/ui/combobox";
import { useCanWrite } from "@/components/session-context";
import { useItemOptions } from "./queries";

type Row = { itemId: string; qty: number };
type Loaded = { itemId: string; itemCode: string; itemName: string; qty: number };

// A product's associated component items, defined on the product (separate from
// any BoM). These pre-fill a new BoM for this product.
export function ProductComponentsPanel({ itemId }: { itemId: string }) {
  const canWrite = useCanWrite("manufacturing");
  const { data: itemOptions = [] } = useItemOptions("bomComponent");
  const [rows, setRows] = useState<Row[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api
      .get<Loaded[]>(`/items/${itemId}/components`)
      .then(({ data }) => {
        setRows(data.map((d) => ({ itemId: d.itemId, qty: d.qty })));
        setLoaded(true);
      })
      .catch(() => setLoaded(true));
  }, [itemId]);

  // Both tiers are selectable; label each so product-level vs central is clear
  // in the single dropdown, and surface it again as a badge + link on each row.
  const isProductLevel = (lvl?: string) => lvl === "PRODUCT";
  const tierOf = (lvl?: string) => (isProductLevel(lvl) ? "Product-level" : "Central");
  const options = itemOptions
    .filter((o) => o.id !== itemId)
    .map((o) => ({
      value: o.id,
      label: `${o.itemCode} — ${o.itemName} · ${tierOf(o.itemLevel)}`,
    }));
  const optById = new Map(itemOptions.map((o) => [o.id, o]));
  const detailHref = (id: string) =>
    isProductLevel(optById.get(id)?.itemLevel)
      ? `/stock/product-items/${id}`
      : `/stock/items/${id}`;

  async function save() {
    setSaving(true);
    try {
      const components = rows.filter((r) => r.itemId).map((r) => ({ itemId: r.itemId, qty: r.qty > 0 ? r.qty : 1 }));
      await api.put(`/items/${itemId}/components`, { components });
      toast.success("Associated items saved");
    } catch {
      toast.error("Couldn't save");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
        <CardTitle className="text-sm">Associated items</CardTitle>
        {canWrite && (
          <div className="flex items-center gap-2">
            <Button
              asChild
              size="sm"
              variant="outline"
            >
              <Link href={`/manufacturing/bom/new?itemId=${itemId}`}>Create BoM</Link>
            </Button>
            <Button size="sm" disabled={saving} onClick={save}>
              {saving ? "Saving…" : "Save"}
            </Button>
          </div>
        )}
      </CardHeader>
      <CardContent className="space-y-2">
        <p className="text-xs text-muted-foreground">
          The items that make this product — product-level and/or central, each
          with the quantity needed. They pre-fill a new BoM (still editable there)
          — defining them here doesn&apos;t create a BoM by itself.
        </p>
        {rows.length > 0 && (
          <div className="flex gap-2 px-0.5 text-[11px] font-medium text-muted-foreground">
            <span className="flex-1">Item · tier</span>
            <span className="w-28">Qty needed</span>
            {canWrite && <span className="w-9" />}
          </div>
        )}
        {!loaded ? (
          <p className="py-4 text-center text-sm text-muted-foreground">Loading…</p>
        ) : (
          <>
            {rows.map((row, i) => {
              const opt = row.itemId ? optById.get(row.itemId) : undefined;
              const productLevel = isProductLevel(opt?.itemLevel);
              return (
              <div key={i} className="flex items-start gap-2">
                <div className="min-w-0 flex-1 space-y-1">
                  <Combobox
                    options={options}
                    value={row.itemId}
                    onChange={(v) =>
                      setRows((arr) => arr.map((x, j) => (j === i ? { ...x, itemId: v } : x)))
                    }
                    placeholder="Select a component item…"
                    searchPlaceholder="Search items…"
                  />
                  {opt && (
                    <div className="flex items-center gap-2 pl-0.5">
                      <Badge
                        variant="outline"
                        className={
                          productLevel
                            ? "border-blue-500/30 bg-blue-500/10 text-blue-600 dark:text-blue-400"
                            : "border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400"
                        }
                      >
                        {productLevel ? "Product-level" : "Central"}
                      </Badge>
                      <Link
                        href={detailHref(row.itemId)}
                        className="inline-flex items-center gap-0.5 text-xs text-primary hover:underline"
                      >
                        View item <ExternalLink className="size-3" />
                      </Link>
                    </div>
                  )}
                </div>
                <Input
                  type="number"
                  step="0.001"
                  min="0"
                  className="w-28"
                  value={row.qty}
                  onChange={(e) =>
                    setRows((arr) =>
                      arr.map((x, j) =>
                        j === i ? { ...x, qty: e.target.value === "" ? 0 : Number(e.target.value) } : x,
                      ),
                    )
                  }
                  disabled={!canWrite}
                />
                {canWrite && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-9"
                    onClick={() => setRows((arr) => arr.filter((_, j) => j !== i))}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                )}
              </div>
              );
            })}
            {rows.length === 0 && (
              <p className="py-2 text-sm text-muted-foreground">
                No components linked yet.
              </p>
            )}
            {canWrite && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setRows((arr) => [...arr, { itemId: "", qty: 1 }])}
              >
                <Plus className="size-4" /> Add item
              </Button>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
