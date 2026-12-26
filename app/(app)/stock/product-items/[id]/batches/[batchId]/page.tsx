import { BatchDetail } from "@/features/batches/batch-detail";

export const metadata = { title: "Batch · Seeka Motor" };
export const dynamic = "force-dynamic";

export default async function ProductItemBatchPage({
  params,
}: {
  params: Promise<{ id: string; batchId: string }>;
}) {
  const { id, batchId } = await params;
  return (
    <BatchDetail batchId={batchId} backToItemId={id} basePath="/stock/product-items" />
  );
}
