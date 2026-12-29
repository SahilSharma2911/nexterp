import { PageHeader } from "@/components/page-header";
import { AllocationTradeForm } from "@/features/allocation-trade/allocation-trade-form";
import { approverLabelForArea } from "@/lib/services/rbac";

export const metadata = { title: "New Allocation · Seeka Motor" };
export const dynamic = "force-dynamic";

// Stock-outflow sale: sell to a dealer, sell to a customer, or issue under
// warranty. Dealer returns are handled in the Returns & replacements flow.
export default async function NewAllocationPage() {
  const approverLabel = await approverLabelForArea("stock");
  return (
    <>
      <PageHeader
        title="New Allocation / Sale"
        subtitle="Sell to a dealer, sell to a customer, or issue under warranty"
      />
      <AllocationTradeForm approverLabel={approverLabel} />
    </>
  );
}
