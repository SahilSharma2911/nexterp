"use client";

import Link from "next/link";
import { Undo2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ClientDataTable } from "@/components/data-table/client-data-table";
import { useCanWrite } from "@/components/session-context";
import { returnColumns } from "./return-columns";
import { useDealerReturns } from "./queries";

export function DealerReturnsList() {
  const { data: rows = [], isLoading } = useDealerReturns();
  const canWrite = useCanWrite("stock");

  if (isLoading) {
    return (
      <div className="space-y-2">
        <Skeleton className="h-11 w-full" />
        <Skeleton className="h-11 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        Stock a dealer or distributor sends back — Stock / Admin reviews each and
        either <span className="font-medium text-foreground">scraps</span> it
        (gone from inventory) or <span className="font-medium text-foreground">replaces</span>{" "}
        it (scrap + a fresh one allocated back from main stock). Stock moves only
        on acceptance.
      </p>

      {rows.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 p-10 text-center">
            <span className="flex size-12 items-center justify-center rounded-full bg-muted">
              <Undo2 className="size-6 text-muted-foreground" />
            </span>
            <div>
              <p className="font-medium">No returns or replacements yet</p>
              <p className="text-sm text-muted-foreground">
                Raise a return when a dealer sends excess or damaged stock back —
                Stock / Admin then scraps or replaces it.
              </p>
            </div>
            {canWrite && (
              <Button asChild>
                <Link href="/stock/item-requests/returns/new">
                  <Plus className="size-4" /> New return / replacement
                </Link>
              </Button>
            )}
          </CardContent>
        </Card>
      ) : (
        <ClientDataTable
          columns={returnColumns}
          data={rows}
          searchPlaceholder="Search ref, dealer, reason…"
          emptyMessage="No returns match your search."
        />
      )}
    </div>
  );
}
