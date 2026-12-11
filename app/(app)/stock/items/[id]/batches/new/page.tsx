import { notFound } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { BatchForm } from "@/features/batches/batch-form";
import { getItemById } from "@/lib/services/items";

export const metadata = { title: "New Batch · Seeka Motor" };
export const dynamic = "force-dynamic";

// Create a batch/lot under its item, mirroring /stock/items/[id]/units/new.
export default async function NewItemBatchPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const item = await getItemById(id);
  if (!item) notFound();
  return (
    <>
      <PageHeader
        title="New batch"
        subtitle={`Register a lot of ${item.itemName}`}
      />
      <BatchForm prefillItemId={id} successBase={`/stock/items/${id}/batches`} />
    </>
  );
}
