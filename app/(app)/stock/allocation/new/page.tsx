import { PageHeader } from "@/components/page-header";
import { AllocationTradeForm } from "@/features/allocation-trade/allocation-trade-form";
import { approverLabelForArea } from "@/lib/services/rbac";

export const metadata = { title: "New Allocation · Seeka Motor" };
export const dynamic = "force-dynamic";

// One module for every stock-outflow: sell to a dealer, sell to a customer,
// issue under warranty, or take a dealer return.
export default async function NewAllocationPage() {
  const approverLabel = await approverLabelForArea("stock");
  return (
    <>
      <PageHeader
        title="New Allocation / Sale"
        subtitle="Sell to a dealer, sell to a customer, issue under warranty, or take a return — all in one place"
      />
      <AllocationTradeForm approverLabel={approverLabel} />
    </>
  );
}
