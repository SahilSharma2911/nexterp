import { PageHeader } from "@/components/page-header";
import { BatchForm } from "@/features/batches/batch-form";

export const metadata = { title: "Edit Batch · Seeka Motor" };
export const dynamic = "force-dynamic";

// Edit a batch/lot under its product (stays on /stock/products/[id]/batches/…).
export default async function EditProductBatchPage({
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
        successBase={`/stock/products/${id}/batches`}
      />
    </>
  );
}
