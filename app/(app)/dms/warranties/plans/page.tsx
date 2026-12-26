import { PageHeader } from "@/components/page-header";
import { NewButton } from "@/components/new-button";
import { WarrantyPlansGrid } from "@/modules/dms/warranty-plans/plans-grid";

export const metadata = { title: "Warranty Plans · Seeka Motor" };
export const dynamic = "force-dynamic";

export default function WarrantyPlansPage() {
  return (
    <>
      <PageHeader
        title="Warranty Plans"
        subtitle="Reusable coverage templates — set each component's term once (months + km, claimable %, transferable), then apply at registration"
        actions={
          <NewButton href="/dms/warranties/plans/new" label="New Plan" area="dms" />
        }
      />
      <WarrantyPlansGrid />
    </>
  );
}
