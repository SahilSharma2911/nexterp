import { PageHeader } from "@/components/page-header";
import { DuplicatesView } from "@/modules/crm/customers/duplicates-view";

export const metadata = { title: "Duplicate Customers · Seeka CRM" };
export const dynamic = "force-dynamic";

export default function DuplicatesPage() {
  return (
    <>
      <PageHeader
        title="Duplicate customers"
        subtitle="Possible duplicates across the network — merge them (all history is kept) or mark them as different people"
      />
      <DuplicatesView />
    </>
  );
}
