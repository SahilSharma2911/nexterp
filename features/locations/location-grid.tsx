"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Container, Plus, Rows3, Search, Warehouse } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { useCanWrite } from "@/components/session-context";
import { cn } from "@/lib/utils";
import type { LocationWarehouse } from "@/lib/services/locations";

export function LocationGrid({ data }: { data: LocationWarehouse[] }) {
  const canWrite = useCanWrite("stock");
  const [q, setQ] = useState("");

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return data;
    return data.filter((w) => {
      const hay = [
        w.name,
        w.type,
        w.kind,
        ...w.racks.flatMap((r) => [
          r.code,
          r.name,
          ...r.bins.map((b) => b.code),
        ]),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return hay.includes(needle);
    });
  }, [data, q]);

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

      {filtered.length === 0 ? (
        <div className="rounded-lg border border-dashed py-14 text-center text-sm text-muted-foreground">
          No locations found.
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((w) => (
            <Link
              key={w.id}
              href={`/stock/warehouses/${w.id}`}
              className={cn(
                "group flex flex-col gap-3 rounded-xl border bg-card p-4 shadow-sm transition-all hover:border-primary/40 hover:shadow-md",
                w.disabled && "opacity-60",
              )}
            >
              <div className="flex items-start gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Warehouse className="size-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold group-hover:text-primary">
                    {w.name}
                  </p>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {w.type && (
                      <Badge variant="outline" className="text-[10px]">
                        {w.type}
                      </Badge>
                    )}
                    {w.kind && (
                      <Badge variant="secondary" className="text-[10px]">
                        {w.kind}
                      </Badge>
                    )}
                    {w.disabled && (
                      <Badge variant="secondary" className="text-[10px]">
                        Disabled
                      </Badge>
                    )}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-4 border-t pt-3 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <Rows3 className="size-3.5" />
                  {w.racks.length} rack{w.racks.length === 1 ? "" : "s"}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Container className="size-3.5" />
                  {w.binCount} bin{w.binCount === 1 ? "" : "s"}
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
