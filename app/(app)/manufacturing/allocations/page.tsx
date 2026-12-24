"use client";

import Link from "next/link";
import { Plus } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { useCanWrite } from "@/components/session-context";
import { AllocationsAnalytics } from "@/features/allocations/allocations-analytics";
import { AllocationsList } from "@/features/allocations/allocations-list";

export default function AllocationsPage() {
  const canWrite = useCanWrite("manufacturing");
  return (
    <>
      <PageHeader
        title="Allocations"
        subtitle="Hand materials straight to a production team's store — the admin shortcut around the request flow"
        actions={
          canWrite && (
            <Button asChild>
              <Link href="/manufacturing/allocations/new">
                <Plus className="size-4" /> New allocation
              </Link>
            </Button>
          )
        }
      />
      <AllocationsAnalytics />
      <AllocationsList />
    </>
  );
}
