import { PageHeader } from "@/components/page-header";
import { DealerAllocationForm } from "@/features/dealer-stock/allocation-form";

export const metadata = { title: "Dealer Allocation · Seeka Motor" };

export const dynamic = "force-dynamic";

export default async function DealerAllocatePage({
  searchParams,
}: {
  searchParams: Promise<{ items?: string }>;
}) {
  const { items } = await searchParams;
  const initialItemIds = (items ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  return (
    <>
      <PageHeader
        title="Allocate / Return Dealer Stock"
        subtitle="Move stock to or from a dealer warehouse"
      />
      <DealerAllocationForm initialItemIds={initialItemIds} />
    </>
  );
}
