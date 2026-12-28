import { PageHeader } from "@/components/page-header";
import { NewButton } from "@/components/new-button";
import { WarrantyPlansGrid } from "@/modules/dms/warranty-plans/plans-grid";
import { WarrantyAutoRegisterToggle } from "@/modules/dms/warranty-plans/auto-register-toggle";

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
      <div className="mb-5">
        <WarrantyAutoRegisterToggle />
      </div>
      <WarrantyPlansGrid />
    </>
  );
}
