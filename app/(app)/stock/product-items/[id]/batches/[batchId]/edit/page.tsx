import { PageHeader } from "@/components/page-header";
import { BatchForm } from "@/features/batches/batch-form";

export const metadata = { title: "Edit Batch · Seeka Motor" };
export const dynamic = "force-dynamic";

export default async function EditProductItemBatchPage({
  params,
}: {
  params: Promise<{ id: string; batchId: string }>;
}) {
  const { id, batchId } = await params;
  return (
    <>
      <PageHeader title="Edit batch" subtitle="Update this lot's details" />
      <BatchForm
        batchId={batchId}
        successBase={`/stock/product-items/${id}/batches`}
      />
    </>
  );
}
