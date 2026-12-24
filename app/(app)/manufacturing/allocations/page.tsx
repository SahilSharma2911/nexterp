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
  const canWrite = useCanWrite("manufacturing");
  const [tab, setTab] = useState("allocations");
  return (
    <>
      <PageHeader
        title="Allocations & Requests"
        subtitle="Push materials to a team's store directly, or track the requests teams raise — the manufacturing view of the universal request flow"
        actions={
          canWrite &&
          (tab === "allocations" ? (
            <Button asChild>
              <Link href="/manufacturing/allocations/new">
                <Plus className="size-4" /> New allocation
              </Link>
            </Button>
          ) : (
            <Button asChild>
              <Link href="/approvals/new?type=REQUEST_MATERIALS">
                <Plus className="size-4" /> New request
              </Link>
            </Button>
          ))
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
