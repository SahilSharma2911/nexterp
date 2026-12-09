import { PageHeader } from "@/components/page-header";
import { NewButton } from "@/components/new-button";
import { DeliveryNotesTable } from "@/features/delivery-note/delivery-notes-table";
import { DeliveryOverview } from "@/features/delivery-note/delivery-overview";
import { getDeliveryOverview } from "@/lib/services/delivery-note";

export const metadata = { title: "Delivery Notes · Seeka Motor" };

export const dynamic = "force-dynamic";

export default async function DeliveryNoteListPage() {
  const overview = await getDeliveryOverview();
  return (
    <>
      <PageHeader
        title="Delivery Notes"
        subtitle="Ship goods to customers"
        actions={
          <NewButton
            href="/selling/delivery-note/new"
            label="New Delivery Note"
            area="selling"
          />
        }
      />
      <DeliveryOverview data={overview} compact />
      <DeliveryNotesTable />
    </>
  );
}
