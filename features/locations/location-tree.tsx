"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Boxes,
  ChevronDown,
  ChevronRight,
  Container,
  Plus,
  Rows3,
  Search,
  Warehouse as WarehouseIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { useCanWrite } from "@/components/session-context";
import { cn } from "@/lib/utils";
import type { LocationWarehouse } from "@/lib/services/locations";

function matches(w: LocationWarehouse, q: string) {
  if (!q) return true;
  const hay = [
    w.name,
    w.type,
    w.kind,
    ...w.racks.flatMap((r) => [
      r.code,
      r.name,
      r.aisle,
      ...r.bins.flatMap((b) => [b.code, b.name]),
    ]),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return hay.includes(q.toLowerCase());
}

export function LocationTree({ data }: { data: LocationWarehouse[] }) {
  const canWrite = useCanWrite("stock");
  const [q, setQ] = useState("");
  const [openW, setOpenW] = useState<Set<string>>(new Set());
  const [openR, setOpenR] = useState<Set<string>>(new Set());

  const filtered = useMemo(
    () => data.filter((w) => matches(w, q)),
    [data, q],
  );

  function toggle(set: Set<string>, setter: (s: Set<string>) => void, id: string) {
    const next = new Set(set);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setter(next);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="relative w-full max-w-xs">
          <Search className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search warehouse · rack · bin…"
            className="pl-8"
          />
        </div>
        {canWrite && (
          <Button asChild>
            <Link href="/stock/warehouses/new">
              <Plus className="size-4" />
              New Warehouse
            </Link>
          </Button>
        )}
      </div>

      <div className="divide-y rounded-lg border">
        {filtered.length === 0 && (
          <p className="p-6 text-center text-sm text-muted-foreground">
            No locations found.
          </p>
        )}

        {filtered.map((w) => {
          const wOpen = openW.has(w.id) || !!q;
          return (
            <div key={w.id}>
              {/* Warehouse row */}
              <div className="flex items-center gap-2 px-3 py-2.5 hover:bg-accent/40">
                <button
                  type="button"
                  onClick={() => toggle(openW, setOpenW, w.id)}
                  className="text-muted-foreground hover:text-foreground"
                  aria-label="Toggle"
                >
                  {wOpen ? (
                    <ChevronDown className="size-4" />
                  ) : (
                    <ChevronRight className="size-4" />
                  )}
                </button>
                <WarehouseIcon className="size-4 text-muted-foreground" />
                <Link
                  href={`/stock/warehouses/${w.id}`}
                  className={cn(
                    "font-medium hover:underline",
                    w.disabled && "text-muted-foreground line-through",
                  )}
                >
                  {w.name}
                </Link>
                {w.type && <Badge variant="outline">{w.type}</Badge>}
                {w.kind && <Badge variant="secondary">{w.kind}</Badge>}
                <span className="ml-1 text-xs text-muted-foreground">
                  {w.racks.length} rack{w.racks.length === 1 ? "" : "s"} ·{" "}
                  {w.binCount} bin{w.binCount === 1 ? "" : "s"}
                </span>
                {canWrite && (
                  <Button
                    asChild
                    variant="ghost"
                    size="sm"
                    className="ml-auto h-7 text-xs"
                  >
                    <Link href={`/stock/racks/new?warehouseId=${w.id}`}>
                      <Rows3 className="size-3.5" />
                      Rack
                    </Link>
                  </Button>
                )}
              </div>

              {/* Racks */}
              {wOpen && (
                <div className="bg-muted/20">
                  {w.racks.length === 0 && (
                    <p className="py-2 pr-3 pl-11 text-xs text-muted-foreground">
                      No racks yet.
                    </p>
                  )}
                  {w.racks.map((r) => {
                    const rOpen = openR.has(r.id) || !!q;
                    return (
                      <div key={r.id}>
                        <div className="flex items-center gap-2 py-2 pr-3 pl-8 hover:bg-accent/40">
                          <button
                            type="button"
                            onClick={() => toggle(openR, setOpenR, r.id)}
                            className="text-muted-foreground hover:text-foreground"
                            aria-label="Toggle"
                          >
                            {rOpen ? (
                              <ChevronDown className="size-4" />
                            ) : (
                              <ChevronRight className="size-4" />
                            )}
                          </button>
                          <Rows3 className="size-4 text-muted-foreground" />
                          <Link
                            href={`/stock/racks/${r.id}`}
                            className={cn(
                              "font-mono text-xs font-medium hover:underline",
                              r.disabled &&
                                "text-muted-foreground line-through",
                            )}
                          >
                            {r.code}
                          </Link>
                          {r.name && (
                            <span className="text-sm text-muted-foreground">
                              {r.name}
                            </span>
                          )}
                          {r.aisle && (
                            <Badge variant="outline">{r.aisle}</Badge>
                          )}
                          <span className="ml-1 text-xs text-muted-foreground">
                            {r.bins.length} bin{r.bins.length === 1 ? "" : "s"}
                          </span>
                          {canWrite && (
                            <Button
                              asChild
                              variant="ghost"
                              size="sm"
                              className="ml-auto h-7 text-xs"
                            >
                              <Link href={`/stock/bins/new?rackId=${r.id}`}>
                                <Container className="size-3.5" />
                                Bin
                              </Link>
                            </Button>
                          )}
                        </div>

                        {/* Bins */}
                        {rOpen && (
                          <div className="flex flex-wrap gap-1.5 py-2 pr-3 pl-16">
                            {r.bins.length === 0 && (
                              <span className="text-xs text-muted-foreground">
                                No bins yet.
                              </span>
                            )}
                            {r.bins.map((b) => (
                              <Link
                                key={b.id}
                                href={`/stock/bins/${b.id}`}
                                className={cn(
                                  "inline-flex items-center gap-1.5 rounded border bg-card px-2 py-1 text-xs hover:bg-accent",
                                  b.disabled &&
                                    "text-muted-foreground line-through",
                                )}
                                title={b.name ?? undefined}
                              >
                                <Container className="size-3 text-muted-foreground" />
                                <span className="font-mono">{b.code}</span>
                                {b.itemCount > 0 && (
                                  <span className="inline-flex items-center gap-0.5 text-muted-foreground">
                                    <Boxes className="size-3" />
                                    {b.itemCount}
                                  </span>
                                )}
                              </Link>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
