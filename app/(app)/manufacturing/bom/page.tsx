import { PageHeader } from "@/components/page-header";
import { NewButton } from "@/components/new-button";
import { BomsTable } from "@/features/bom/boms-table";
import { BomDashboard } from "@/features/bom/bom-dashboard";
import { getBomDashboard } from "@/lib/services/bom";

export const metadata = { title: "BOM · Seeka Motor" };

export const dynamic = "force-dynamic";

export default async function BomListPage() {
  const dashboard = await getBomDashboard();
  return (
    <>
      <PageHeader
        title="Bill of Materials"
        subtitle="Component recipes for manufactured items"
        actions={
          <NewButton
            href="/manufacturing/bom/new"
            label="New BOM"
            area="manufacturing"
          />
        }
      />
      <BomDashboard data={dashboard} />
      <BomsTable />
    </>
  );
}
