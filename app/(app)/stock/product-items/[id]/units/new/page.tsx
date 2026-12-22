import { notFound } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { SerialForm } from "@/features/serials/serial-form";
import { getItemById } from "@/lib/services/items";

export const metadata = { title: "New Unit · Seeka Motor" };
export const dynamic = "force-dynamic";

export default async function NewProductItemUnitPage({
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
        title="New serial number"
        subtitle={`Register an individual serialed unit of ${item.itemName}`}
      />
      <SerialForm prefillItemId={id} successBase={`/stock/product-items/${id}/units`} />
    </>
  );
}
