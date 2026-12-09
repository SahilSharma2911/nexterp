import { PageHeader } from "@/components/page-header";
import { NewButton } from "@/components/new-button";
import { WarrantyPlansTable } from "@/modules/dms/warranty-plans/plans-table";

export const metadata = { title: "Warranty Plans · Seeka Motor" };
export const dynamic = "force-dynamic";

export default function WarrantyPlansPage() {
  return (
    <>
      <PageHeader
        title="Warranty Plans"
        subtitle="Reusable coverage templates — set component terms once, apply at registration"
        actions={
          <NewButton href="/dms/warranties/plans/new" label="New Plan" area="dms" />
        }
      />
      <WarrantyPlansTable />
    </>
  );
}
