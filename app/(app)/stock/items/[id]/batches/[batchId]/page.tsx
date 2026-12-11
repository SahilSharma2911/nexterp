import { BatchDetail } from "@/features/batches/batch-detail";

export const metadata = { title: "Batch · Seeka Motor" };
export const dynamic = "force-dynamic";

// A single batch/lot, shown under its item (not the standalone batches route),
// mirroring how units live under /stock/items/[id]/units/[serialId].
export default async function ItemBatchPage({
  params,
}: {
  params: Promise<{ id: string; batchId: string }>;
}) {
  const { id, batchId } = await params;
  return <BatchDetail batchId={batchId} backToItemId={id} />;
}
