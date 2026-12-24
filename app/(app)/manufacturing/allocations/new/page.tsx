import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { AllocationForm } from "@/features/allocations/allocation-form";

export const metadata = { title: "New Allocation · Seeka Motor" };

export default function NewAllocationPage() {
  return (
    <>
      <Link
        href="/manufacturing/allocations"
        className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> Allocations
      </Link>
      <PageHeader
        title="Allocate materials"
        subtitle="Move stock from a warehouse directly into a production team's store"
      />
      <AllocationForm />
    </>
  );
}
