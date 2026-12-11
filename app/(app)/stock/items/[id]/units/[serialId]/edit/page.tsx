import { PageHeader } from "@/components/page-header";
import { SerialForm } from "@/features/serials/serial-form";

export const metadata = { title: "Edit Unit · Seeka Motor" };
export const dynamic = "force-dynamic";

// Edit a unit under its item (stays on /stock/items/[id]/units/…).
export default async function EditItemUnitPage({
  params,
}: {
  params: Promise<{ id: string; serialId: string }>;
}) {
  const { id, serialId } = await params;
  return (
    <>
      <PageHeader title="Edit unit" subtitle="Update this unit's details" />
      <SerialForm
        serialId={serialId}
        successBase={`/stock/items/${id}/units`}
      />
    </>
  );
}
