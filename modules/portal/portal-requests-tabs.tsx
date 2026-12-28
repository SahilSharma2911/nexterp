"use client";

import Link from "next/link";
import { parseAsString, useQueryState } from "nuqs";
import { PackagePlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ClientDataTable } from "@/components/data-table/client-data-table";
import { portalRequestColumns } from "./portal-request-columns";
import { fmtDateTime, fmtQty } from "@/lib/format";
import type { ItemRequestListItem } from "@/features/item-requests/schema";

type Outgoing = {
  id: string;
  name: string;
  dealerName: string;
  itemsLabel: string;
  qty: number;
  status: string;
  at: string;
};

const OUT_TONE: Record<string, string> = {
  IN_TRANSIT: "bg-indigo-500/15 text-indigo-600 dark:text-indigo-400",
  RECEIVED: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
};
const OUT_LABEL: Record<string, string> = {
  IN_TRANSIT: "In transit",
  RECEIVED: "Received",
};

function Count({ n }: { n: number }) {
  if (n === 0) return null;
  return <span className="ml-1.5 text-xs text-muted-foreground">{n}</span>;
}

export function PortalRequestsTabs({
  requests,
  fromSeeka,
  fromDistributor,
  toDealers,
  isDistributor,
}: {
  requests: ItemRequestListItem[];
  fromSeeka: ItemRequestListItem[];
  fromDistributor: ItemRequestListItem[];
  toDealers: Outgoing[];
  isDistributor: boolean;
}) {
  const [tab, setTab] = useQueryState(
    "tab",
    parseAsString.withDefault("requests"),
  );
  const hasDistributor = fromDistributor.length > 0;

  return (
    <Tabs value={tab} onValueChange={setTab}>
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
      </TabsList>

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
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm text-muted-foreground">
              Stock you&apos;ve allocated to your dealers — in transit until they
              confirm receipt.
            </p>
            <Button asChild size="sm">
              <Link href="/portal/requests/allocate">
                <PackagePlus className="size-4" /> Allocate to a dealer
              </Link>
            </Button>
          </div>
          <Card>
            <CardContent className="overflow-x-auto p-0">
              {toDealers.length === 0 ? (
                <p className="px-6 py-8 text-center text-sm text-muted-foreground">
                  You haven&apos;t allocated to any dealer yet. Use{" "}
                  <strong>Allocate to a dealer</strong> to send stock.
                </p>
              ) : (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-left text-xs text-muted-foreground">
                      <th className="p-3 font-medium">Reference</th>
                      <th className="p-3 font-medium">Dealer</th>
                      <th className="p-3 font-medium">Items</th>
                      <th className="p-3 text-right font-medium">Qty</th>
                      <th className="p-3 font-medium">Status</th>
                      <th className="p-3 font-medium">Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {toDealers.map((a) => (
                      <tr key={a.id} className="border-b last:border-0 hover:bg-muted/40">
                        <td className="p-3 font-mono text-xs">{a.name}</td>
                        <td className="p-3 font-medium">{a.dealerName}</td>
                        <td className="p-3 text-muted-foreground">{a.itemsLabel}</td>
                        <td className="p-3 text-right tabular-nums">{fmtQty(a.qty)}</td>
                        <td className="p-3">
                          <Badge
                            variant="secondary"
                            className={OUT_TONE[a.status] ?? ""}
                          >
                            {OUT_LABEL[a.status] ?? a.status.toLowerCase()}
                          </Badge>
                        </td>
                        <td className="p-3 whitespace-nowrap text-muted-foreground">
                          {fmtDateTime(a.at)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      )}
    </Tabs>
  );
}
