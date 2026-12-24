"use client";

import { useState } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useCanWrite } from "@/components/session-context";
import { AllocationsAnalytics } from "@/features/allocations/allocations-analytics";
import { AllocationsList } from "@/features/allocations/allocations-list";
import { ManufacturingRequests } from "@/features/allocations/manufacturing-requests";

export default function AllocationsPage() {
  // Allocating = pushing stock into a team's store (Store/Admin). Requesting =
  // what a production team does. Different permissions.
  const canAllocate = useCanWrite("stock");
  const canRequest = useCanWrite("manufacturing");
  // A team that can't allocate lands on its own Requests tab.
  const [tab, setTab] = useState(canAllocate ? "allocations" : "requests");
  return (
    <>
      <PageHeader
        title="Allocations & Requests"
        subtitle="Push materials to a team's store directly, or track the requests teams raise — the manufacturing view of the universal request flow"
        actions={
          tab === "allocations"
            ? canAllocate && (
                <Button asChild>
                  <Link href="/manufacturing/allocations/new">
                    <Plus className="size-4" /> New allocation
                  </Link>
                </Button>
              )
            : canRequest && (
                <Button asChild>
                  <Link href="/manufacturing/allocations/requests/new">
                    <Plus className="size-4" /> New request
                  </Link>
                </Button>
              )
        }
      />
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="allocations">Allocations</TabsTrigger>
          <TabsTrigger value="requests">Material requests</TabsTrigger>
        </TabsList>
        <TabsContent value="allocations" className="mt-4">
          <AllocationsAnalytics />
          <AllocationsList />
        </TabsContent>
        <TabsContent value="requests" className="mt-4">
          <ManufacturingRequests />
        </TabsContent>
      </Tabs>
    </>
  );
}
