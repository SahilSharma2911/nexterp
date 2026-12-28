"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeftRight, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { ClientDataTable } from "@/components/data-table/client-data-table";
import { useCanWrite } from "@/components/session-context";
import { allocationColumns } from "./allocation-columns";
import { useDealerAllocations } from "./queries";

export function DealerAllocationsList() {
  const { data: rows = [], isLoading } = useDealerAllocations();
  const canWrite = useCanWrite("stock");
  const [dealer, setDealer] = useState("all");

  const dealers = useMemo(
    () => [...new Set(rows.map((r) => r.dealerName).filter(Boolean))].sort() as string[],
    [rows],
  );
  const data = useMemo(
    () => (dealer === "all" ? rows : rows.filter((r) => r.dealerName === dealer)),
    [rows, dealer],
  );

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
    <ClientDataTable
      columns={allocationColumns}
      data={data}
      searchPlaceholder="Search ref, dealer, item, warehouse…"
      emptyMessage="No allocations match your filters."
      toolbar={
        dealers.length > 1 ? (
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
        ) : undefined
      }
    />
  );
}
