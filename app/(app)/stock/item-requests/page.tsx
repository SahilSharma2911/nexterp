"use client";

import Link from "next/link";
import { Plus } from "lucide-react";
import { parseAsString, useQueryState } from "nuqs";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useCanWrite } from "@/components/session-context";
import { ItemRequestsView } from "@/features/item-requests/item-requests-view";
import { DealerOverview } from "@/features/distribution/dealer-overview";
import { DealerAllocationsList } from "@/features/distribution/dealer-allocations-list";
import { DealerReturnsList } from "@/features/distribution/dealer-returns-list";

// New-button href + label per tab (Overview is read-only, so none).
const NEW: Record<string, { href: string; label: string } | null> = {
  overview: null,
  allocations: { href: "/stock/allocation/new", label: "New allocation / sale" },
  requests: { href: "/stock/item-requests/new", label: "New request" },
  returns: { href: "/stock/item-requests/returns/new", label: "New return / replacement" },
};

export default function DistributionPage() {
  const canWrite = useCanWrite("stock");
  const [tab, setTab] = useQueryState("tab", parseAsString.withDefault("overview"));
  const n = NEW[tab];

  return (
    <>
      <PageHeader
        title="Distribution"
        subtitle="Stock flowing to and from dealers & distributors — allocate, field requests, return & replace — all in one place"
        actions={
          canWrite &&
          n && (
            <Button asChild>
              <Link href={n.href}>
                <Plus className="size-4" /> {n.label}
              </Link>
            </Button>
          )
        }
      />
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="allocations">Allocations</TabsTrigger>
          <TabsTrigger value="requests">Requests</TabsTrigger>
          <TabsTrigger value="returns">Returns &amp; replacements</TabsTrigger>
        </TabsList>
        <TabsContent value="overview" className="mt-4">
          <DealerOverview />
        </TabsContent>
        <TabsContent value="allocations" className="mt-4">
          <DealerAllocationsList />
        </TabsContent>
        <TabsContent value="requests" className="mt-4">
          <ItemRequestsView />
        </TabsContent>
        <TabsContent value="returns" className="mt-4">
          <DealerReturnsList />
        </TabsContent>
      </Tabs>
    </>
  );
}
