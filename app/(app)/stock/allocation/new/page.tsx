import { PageHeader } from "@/components/page-header";
import { AllocationTradeForm } from "@/features/allocation-trade/allocation-trade-form";

export const metadata = { title: "New Allocation · Seeka Motor" };
export const dynamic = "force-dynamic";

// One module for every stock-outflow: allocate / sell to a dealer, sell to a
// customer, issue under warranty, or take a dealer return.
export default function NewAllocationPage() {
  return (
    <>
      <PageHeader
        title="New Allocation / Sale"
        subtitle="Allocate or sell to a dealer, sell to a customer, issue under warranty, or take a return — all in one place"
      />
      <AllocationTradeForm />
    </>
  );
}
