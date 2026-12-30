"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Factory, PackageCheck, Truck, ClipboardList, Wallet, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { fmtMoney, fmtQty } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { FinishedGoodRow } from "@/lib/services/finished-goods";

// Selectable finished-goods grid. Tick one or more cards → a toolbar appears at
// the top to create vehicle units from them (quantities + dealer allocation are
// set on the next screen).
export function FinishedGoodsProducts({ products }: { products: FinishedGoodRow[] }) {
  const router = useRouter();
  const [picked, setPicked] = useState<Set<string>>(new Set());

  const toggle = (id: string) =>
    setPicked((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const go = () => router.push(`/dms/vehicles/new?items=${[...picked].join(",")}`);

  if (products.length === 0) {
    return (
      <Card>
        <CardContent className="p-6 text-sm text-muted-foreground">
          No finished goods yet. An item appears here once it has a BoM — define one in
          Manufacturing › BOM.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-3">
      {/* Selection toolbar — appears when one or more models are ticked. */}
      {picked.size > 0 && (
        <div className="sticky top-2 z-20 flex items-center justify-between gap-3 rounded-xl border bg-background/95 px-4 py-2.5 shadow-sm backdrop-blur">
          <span className="text-sm font-medium">
            {picked.size} model{picked.size === 1 ? "" : "s"} selected
          </span>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="ghost" onClick={() => setPicked(new Set())}>
              Clear
            </Button>
            <Button size="sm" onClick={go}>
              <Truck className="size-4" /> Create units &amp; allocate
            </Button>
          </div>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {products.map((p) => {
          const built = p.totalProduced > 0;
          const on = picked.has(p.itemId);
          return (
            <Card
              key={p.itemId}
              className={cn(
                "group relative overflow-hidden pt-0 transition-shadow hover:shadow-md",
                on && "ring-2 ring-primary",
              )}
            >
              {/* Selection checkbox — sits above the card body (outside the Link). */}
              <button
                type="button"
                aria-label={on ? "Deselect" : "Select"}
                onClick={() => toggle(p.itemId)}
                className={cn(
                  "absolute left-2 top-2 z-10 flex size-6 items-center justify-center rounded-md border bg-background/90 shadow-sm transition-colors",
                  on ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted",
                )}
              >
                {on && <Check className="size-4" />}
              </button>

              <Link href={`/manufacturing/finished-goods/${p.itemId}`} className="block">
                <div className="relative flex h-36 items-center justify-center overflow-hidden bg-gradient-to-br from-sky-100 via-indigo-100 to-violet-100 dark:from-slate-800 dark:via-indigo-950 dark:to-slate-900">
                  {p.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={p.imageUrl} alt="" className="size-full object-cover transition-transform group-hover:scale-[1.03]" />
                  ) : (
                    <Factory className="size-10 text-foreground/25" />
                  )}
                  <span
                    className={cn(
                      "absolute right-2 top-2 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium",
                      built
                        ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300"
                        : "bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300",
                    )}
                  >
                    <PackageCheck className="size-3" />
                    {built ? `${fmtQty(p.totalProduced)} built` : "Build to order"}
                  </span>
                </div>

                <div className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-semibold group-hover:text-primary">{p.itemName}</p>
                      <p className="font-mono text-xs text-muted-foreground">
                        {p.itemCode}
                        {p.variantOf && <span className="ml-1">· {p.variantOf}</span>}
                      </p>
                    </div>
                    {p.salesRate > 0 && (
                      <span className="shrink-0 text-sm font-semibold tabular-nums">
                        {fmtMoney(p.salesRate)}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1">
                      <ClipboardList className="size-3.5" /> {p.workOrderCount} work order
                      {p.workOrderCount === 1 ? "" : "s"}
                    </span>
                    {p.builtValue > 0 && (
                      <span className="flex items-center gap-1">
                        <Wallet className="size-3.5" /> {fmtMoney(p.builtValue)} built
                      </span>
                    )}
                    {p.rejected > 0 && (
                      <span className="flex items-center gap-1 text-rose-600 dark:text-rose-400">
                        {fmtQty(p.rejected)} rejected
                      </span>
                    )}
                  </div>

                  {p.byDepartment.length > 0 ? (
                    <div className="border-t pt-2">
                      <p className="mb-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                        Built by
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {p.byDepartment.slice(0, 3).map((d) => (
                          <span
                            key={d.name}
                            className="inline-flex items-center gap-1 rounded-full border bg-muted/40 py-0.5 pl-1.5 pr-2 text-xs font-medium"
                            title={`${d.name} built ${fmtQty(d.qty)}`}
                          >
                            <span className="flex size-4 items-center justify-center rounded-full bg-primary/10 text-primary">
                              <Factory className="size-2.5" />
                            </span>
                            {d.name}
                            <span className="tabular-nums text-muted-foreground">· {fmtQty(d.qty)}</span>
                          </span>
                        ))}
                        {p.byDepartment.length > 3 && (
                          <span className="inline-flex items-center rounded-full border px-2 py-0.5 text-xs text-muted-foreground">
                            +{p.byDepartment.length - 3}
                          </span>
                        )}
                      </div>
                    </div>
                  ) : (
                    <p className="border-t pt-2 text-xs text-muted-foreground">
                      Not built yet — produce it with a Work Order.
                    </p>
                  )}
                </div>
              </Link>

              <CardContent className="flex gap-2 px-4 pb-4 pt-0">
                <Button asChild size="sm" variant="outline" className="flex-1">
                  <Link href="/manufacturing/work-order/new">
                    <Factory className="size-4" />
                    Build
                  </Link>
                </Button>
                <Button asChild size="sm" variant="outline" className="flex-1">
                  <Link href={`/dms/vehicles/new?items=${p.itemId}`}>
                    <Truck className="size-4" />
                    Allocate
                  </Link>
                </Button>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
