"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Share2, Plus, ArrowRight, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { fmtMoney, fmtQty, fmtDateTime } from "@/lib/format";
import { useCanWrite } from "@/components/session-context";
import { useAllocations } from "./queries";

export function AllocationsList() {
  const { data: rows = [], isLoading } = useAllocations();
  const canWrite = useCanWrite("manufacturing");
  const [q, setQ] = useState("");
  const [team, setTeam] = useState("all");

  const teams = useMemo(
    () =>
      [...new Set(rows.map((r) => r.departmentName).filter(Boolean))].sort() as string[],
    [rows],
  );
  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows.filter((r) => {
      if (team !== "all" && r.departmentName !== team) return false;
      if (!needle) return true;
      return [r.name, r.departmentName, r.fromWarehouse, r.toWarehouse, r.createdBy]
        .filter(Boolean)
        .some((v) => v!.toLowerCase().includes(needle));
    });
  }, [rows, q, team]);

  if (isLoading) {
    return (
      <div className="space-y-2">
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full" />
      </div>
    );
  }

  if (rows.length === 0) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-3 p-10 text-center">
          <span className="flex size-12 items-center justify-center rounded-full bg-muted">
            <Share2 className="size-6 text-muted-foreground" />
          </span>
          <div>
            <p className="font-medium">No allocations yet</p>
            <p className="text-sm text-muted-foreground">
              Push materials straight into a team&apos;s store — no request needed.
            </p>
          </div>
          {canWrite && (
            <Button asChild>
              <Link href="/manufacturing/allocations/new">
                <Plus className="size-4" /> New allocation
              </Link>
            </Button>
          )}
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-52">
          <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search ref, team, warehouse, person…"
            className="pl-8"
          />
        </div>
        {teams.length > 1 && (
          <Select value={team} onValueChange={setTeam}>
            <SelectTrigger className="w-52">
              <SelectValue placeholder="All teams" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All teams</SelectItem>
              {teams.map((t) => (
                <SelectItem key={t} value={t}>
                  {t}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        <span className="text-xs text-muted-foreground">
          {filtered.length} of {rows.length}
        </span>
      </div>

      <div className="overflow-hidden rounded-lg border">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b bg-muted/40 text-xs text-muted-foreground">
              <th className="px-4 py-2.5 text-left font-medium">Ref</th>
              <th className="px-4 py-2.5 text-left font-medium">Team</th>
              <th className="px-4 py-2.5 text-left font-medium">Movement</th>
              <th className="px-4 py-2.5 text-right font-medium">Items</th>
              <th className="px-4 py-2.5 text-right font-medium">Units</th>
              <th className="px-4 py-2.5 text-right font-medium">Value</th>
              <th className="px-4 py-2.5 text-left font-medium">When</th>
              <th className="px-4 py-2.5 text-left font-medium">By</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 && (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-sm text-muted-foreground">
                  No allocations match your filters.
                </td>
              </tr>
            )}
            {filtered.map((r) => (
            <tr key={r.id} className="border-b last:border-0 hover:bg-muted/30">
              <td className="px-4 py-2.5">
                <Link
                  href={`/manufacturing/allocations/${r.id}`}
                  className="font-mono text-xs text-primary hover:underline"
                >
                  {r.name}
                </Link>
              </td>
              <td className="px-4 py-2.5 font-medium">{r.departmentName ?? "—"}</td>
              <td className="px-4 py-2.5 text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  {r.fromWarehouse ?? "—"}
                  <ArrowRight className="size-3.5" />
                  {r.toWarehouse ?? "—"}
                </span>
              </td>
              <td className="px-4 py-2.5 text-right tabular-nums">{fmtQty(r.itemCount)}</td>
              <td className="px-4 py-2.5 text-right tabular-nums">{fmtQty(r.units)}</td>
              <td className="px-4 py-2.5 text-right tabular-nums">{fmtMoney(r.totalValue)}</td>
              <td className="px-4 py-2.5 text-muted-foreground">{fmtDateTime(r.postingAt)}</td>
              <td className="px-4 py-2.5 text-muted-foreground">{r.createdBy ?? "—"}</td>
            </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
