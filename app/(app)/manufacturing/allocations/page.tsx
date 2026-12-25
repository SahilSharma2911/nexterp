"use client";

import { useState } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useCanWrite } from "@/components/session-context";
import { DistributionOverview } from "@/features/allocations/distribution-overview";
import { AllocationsList } from "@/features/allocations/allocations-list";
import { ManufacturingRequests } from "@/features/allocations/manufacturing-requests";
import { ReturnsList } from "@/features/allocations/returns-list";

// New-button href + label per tab (Overview has none — it's read-only).
const NEW: Record<string, { href: string; label: string } | null> = {
  overview: null,
  allocations: { href: "/manufacturing/allocations/new", label: "New allocation" },
  requests: { href: "/manufacturing/allocations/requests/new", label: "New request" },
  returns: { href: "/manufacturing/allocations/returns/new", label: "New return / replacement" },
};

export default function AllocationsPage() {
  // Allocating = pushing stock into a team's store (Store/Admin). Requesting &
  // returning = what a production team does. Different permissions.
  const canAllocate = useCanWrite("stock");
  const canRequest = useCanWrite("manufacturing");
  // Everyone lands on the Overview cockpit first.
  const [tab, setTab] = useState("overview");

  const canForTab = tab === "allocations" ? canAllocate : canRequest;
  const n = NEW[tab];

  return (
    <>
      <PageHeader
        title="Distribution"
        subtitle="Materials flowing to and from production teams — allocate, request, return & replace — all in one place"
        actions={
          canForTab &&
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
          <TabsTrigger value="requests">Material requests</TabsTrigger>
          <TabsTrigger value="returns">Returns &amp; replacements</TabsTrigger>
        </TabsList>
        <TabsContent value="overview" className="mt-4">
          <DistributionOverview />
        </TabsContent>
        <TabsContent value="allocations" className="mt-4">
          <AllocationsList />
        </TabsContent>
        <TabsContent value="requests" className="mt-4">
          <ManufacturingRequests />
        </TabsContent>
        <TabsContent value="returns" className="mt-4">
          <ReturnsList />
        </TabsContent>
      </Tabs>
    </>
  );
}
