"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeftRight, Plus, Search } from "lucide-react";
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
import { useCanWrite } from "@/components/session-context";
import { AllocationRow } from "@/features/allocation/allocation-row";
import { useDealerAllocations } from "./queries";

export function DealerAllocationsList() {
  const { data: rows = [], isLoading } = useDealerAllocations();
  const canWrite = useCanWrite("stock");
  const [q, setQ] = useState("");
  const [dealer, setDealer] = useState("all");

  const dealers = useMemo(
    () => [...new Set(rows.map((r) => r.dealerName).filter(Boolean))].sort() as string[],
    [rows],
  );
  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows.filter((r) => {
      if (dealer !== "all" && r.dealerName !== dealer) return false;
      if (!needle) return true;
      return [r.ref, r.dealerName, r.counterparty, r.itemsLabel]
        .filter(Boolean)
        .some((v) => v!.toLowerCase().includes(needle));
    });
  }, [rows, q, dealer]);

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
            <ArrowLeftRight className="size-6 text-muted-foreground" />
          </span>
          <div>
            <p className="font-medium">No allocations yet</p>
            <p className="text-sm text-muted-foreground">
              Allocate or sell stock from main inventory straight to a dealer or
              distributor — it shows up here, along with any returns back.
            </p>
          </div>
          {canWrite && (
            <Button asChild>
              <Link href="/stock/allocation/new">
                <Plus className="size-4" /> New allocation / sale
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
            placeholder="Search ref, dealer, item, warehouse…"
            className="pl-8"
          />
        </div>
        {dealers.length > 1 && (
          <Select value={dealer} onValueChange={setDealer}>
            <SelectTrigger className="w-52">
              <SelectValue placeholder="All dealers" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All dealers</SelectItem>
              {dealers.map((d) => (
                <SelectItem key={d} value={d}>
                  {d}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        <span className="text-xs text-muted-foreground">
          {filtered.length} of {rows.length}
        </span>
      </div>

      <Card>
        <CardContent className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-xs text-muted-foreground">
                <th className="p-3 font-medium">Ref</th>
                <th className="p-3 font-medium">When</th>
                <th className="p-3 font-medium">Direction</th>
                <th className="p-3 font-medium">Dealer</th>
                <th className="p-3 font-medium">Items</th>
                <th className="p-3 text-right font-medium">Qty</th>
                <th className="p-3 text-right font-medium">Value</th>
                <th className="p-3 font-medium">Company warehouse</th>
                <th className="p-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={9} className="p-8 text-center text-sm text-muted-foreground">
                    No allocations match your filters.
                  </td>
                </tr>
              )}
              {filtered.map((r) => (
                <AllocationRow key={r.id} row={r} />
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
