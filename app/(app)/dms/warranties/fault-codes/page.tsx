import { PageHeader } from "@/components/page-header";
import { NewButton } from "@/components/new-button";
import { FaultCodesTable } from "@/modules/dms/fault-codes/fault-codes-table";

export const metadata = { title: "Fault Codes · Seeka Motor" };
export const dynamic = "force-dynamic";

export default function FaultCodesPage() {
  return (
    <>
      <PageHeader
        title="Fault Codes"
        subtitle="Diagnostic code catalogue — drives warranty eligibility checks"
        actions={
          <NewButton href="/dms/warranties/fault-codes/new" label="New Fault Code" area="dms" />
        }
      />
      <FaultCodesTable />
    </>
  );
}
