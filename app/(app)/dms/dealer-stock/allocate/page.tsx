import { PageHeader } from "@/components/page-header";
import { DealerAllocationForm } from "@/features/dealer-stock/allocation-form";

export const metadata = { title: "Dealer Allocation · Seeka Motor" };

export const dynamic = "force-dynamic";

export default function DealerAllocatePage() {
  return (
    <>
      <PageHeader
        title="Allocate / Return Dealer Stock"
        subtitle="Move stock to or from a dealer warehouse"
      />
      <DealerAllocationForm />
    </>
  );
}
