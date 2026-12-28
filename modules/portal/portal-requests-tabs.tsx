"use client";

import { parseAsString, useQueryState } from "nuqs";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ClientDataTable } from "@/components/data-table/client-data-table";
import { portalRequestColumns } from "./portal-request-columns";
import type { ItemRequestListItem } from "@/features/item-requests/schema";

export function PortalRequestsTabs({
  requests,
  allocations,
}: {
  requests: ItemRequestListItem[];
  allocations: ItemRequestListItem[];
}) {
  const [tab, setTab] = useQueryState(
    "tab",
    parseAsString.withDefault("requests"),
  );

  return (
    <Tabs value={tab} onValueChange={setTab}>
      <TabsList>
        <TabsTrigger value="requests">
          My requests
          {requests.length > 0 && (
            <span className="ml-1.5 text-xs text-muted-foreground">
              {requests.length}
            </span>
          )}
        </TabsTrigger>
        <TabsTrigger value="allocations">
          Allocations to me
          {allocations.length > 0 && (
            <span className="ml-1.5 text-xs text-muted-foreground">
              {allocations.length}
            </span>
          )}
        </TabsTrigger>
      </TabsList>
      <TabsContent value="requests" className="mt-4">
        <ClientDataTable
          columns={portalRequestColumns}
          data={requests}
          searchPlaceholder="Search your requests…"
          emptyMessage="No requests yet. Click “Raise a request” to ask Seeka for stock."
        />
      </TabsContent>
      <TabsContent value="allocations" className="mt-4">
        <ClientDataTable
          columns={portalRequestColumns}
          data={allocations}
          searchPlaceholder="Search allocations…"
          emptyMessage="Nothing allocated to you yet. Stock Seeka or your distributor sends you shows up here."
        />
      </TabsContent>
    </Tabs>
  );
}
