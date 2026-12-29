"use client";

import Link from "next/link";
import { parseAsString, useQueryState } from "nuqs";
import { PackagePlus, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ClientDataTable } from "@/components/data-table/client-data-table";
import { portalRequestColumns } from "./portal-request-columns";
import { portalReturnColumns, type PortalReturnRow } from "./portal-return-columns";
import {
  portalOutgoingColumns,
  type OutgoingRow,
} from "./portal-outgoing-columns";
import {
  DistributorReturnsReview,
  type DistributorReturnRow,
} from "./distributor-returns-review";
import type { ItemRequestListItem } from "@/features/item-requests/schema";

function Count({ n }: { n: number }) {
  if (n === 0) return null;
  return <span className="ml-1.5 text-xs text-muted-foreground">{n}</span>;
}

export function PortalRequestsTabs({
  requests,
  fromSeeka,
  fromDistributor,
  toDealers,
  returns,
  dealerReturns,
  isDistributor,
}: {
  requests: ItemRequestListItem[];
  fromSeeka: ItemRequestListItem[];
  fromDistributor: ItemRequestListItem[];
  toDealers: OutgoingRow[];
  returns: PortalReturnRow[];
  dealerReturns: DistributorReturnRow[];
  isDistributor: boolean;
}) {
  const [tab, setTab] = useQueryState(
    "tab",
    parseAsString.withDefault("requests"),
  );
  const hasDistributor = fromDistributor.length > 0;

  // The primary action is contextual to the active tab, shown top-right so it's
  // always visible regardless of how long the list below is.
  const topAction =
    tab === "returns" ? (
      <Button asChild size="sm" variant="outline">
        <Link href="/portal/stock/return">
          <Undo2 className="size-4" /> Raise a return
        </Link>
      </Button>
    ) : isDistributor && tab === "todealers" ? (
      <Button asChild size="sm">
        <Link href="/portal/requests/allocate">
          <PackagePlus className="size-4" /> Allocate to a dealer
        </Link>
      </Button>
    ) : null;

  return (
    <Tabs value={tab} onValueChange={setTab}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <TabsList>
          <TabsTrigger value="requests">
            My requests <Count n={requests.length} />
          </TabsTrigger>
          <TabsTrigger value="seeka">
            From Seeka <Count n={fromSeeka.length} />
          </TabsTrigger>
          {hasDistributor && (
            <TabsTrigger value="distributor">
              From my distributor <Count n={fromDistributor.length} />
            </TabsTrigger>
          )}
          {isDistributor && (
            <TabsTrigger value="todealers">
              To my dealers <Count n={toDealers.length} />
            </TabsTrigger>
          )}
          {isDistributor && (
            <TabsTrigger value="dealerreturns">
              Dealer returns <Count n={dealerReturns.length} />
            </TabsTrigger>
          )}
          <TabsTrigger value="returns">
            Returns &amp; replacements <Count n={returns.length} />
          </TabsTrigger>
        </TabsList>
        {topAction}
      </div>

      <TabsContent value="requests" className="mt-4">
        <ClientDataTable
          columns={portalRequestColumns}
          data={requests}
          searchPlaceholder="Search your requests…"
          emptyMessage="No requests yet. Click “Raise a request” to ask for stock."
        />
      </TabsContent>
      <TabsContent value="seeka" className="mt-4">
        <ClientDataTable
          columns={portalRequestColumns}
          data={fromSeeka}
          searchPlaceholder="Search Seeka allocations…"
          emptyMessage="Nothing allocated to you by Seeka yet."
        />
      </TabsContent>
      {hasDistributor && (
        <TabsContent value="distributor" className="mt-4">
          <ClientDataTable
            columns={portalRequestColumns}
            data={fromDistributor}
            searchPlaceholder="Search distributor allocations…"
            emptyMessage="Nothing allocated to you by your distributor yet."
          />
        </TabsContent>
      )}

      {/* Distributor only — what they've allocated out to their dealers. */}
      {isDistributor && (
        <TabsContent value="todealers" className="mt-4 space-y-3">
          <p className="text-sm text-muted-foreground">
            Stock you&apos;ve allocated to your dealers — in transit until they
            confirm receipt.
          </p>
          <ClientDataTable
            columns={portalOutgoingColumns}
            data={toDealers}
            searchPlaceholder="Search allocations to your dealers…"
            emptyMessage="You haven't allocated to any dealer yet. Use “Allocate to a dealer” to send stock."
          />
        </TabsContent>
      )}

      {/* Distributor only — returns their dealers sent them to review/escalate. */}
      {isDistributor && (
        <TabsContent value="dealerreturns" className="mt-4 space-y-3">
          <p className="text-sm text-muted-foreground">
            Returns your dealers sent to you. You review each and escalate it to
            Seeka (who scraps or replaces it), or decline it back to the dealer.
          </p>
          <DistributorReturnsReview rows={dealerReturns} />
        </TabsContent>
      )}

      {/* Returns & replacements the dealer has raised from their own stock. */}
      <TabsContent value="returns" className="mt-4 space-y-3">
        <p className="text-sm text-muted-foreground">
          Stock you&apos;ve sent back — the reviewer either scraps it &amp; sends a
          replacement, or restocks it. Click a reference for the full timeline.
        </p>
        <ClientDataTable
          columns={portalReturnColumns}
          data={returns}
          searchPlaceholder="Search your returns…"
          emptyMessage="You haven't raised any returns yet. Use “Raise a return” or the Return button on My Stock."
        />
      </TabsContent>
    </Tabs>
  );
}
