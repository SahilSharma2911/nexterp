import { CentralOnly } from "@/modules/crm/central-only";
import { PageHeader } from "@/components/page-header";
import { NetworkCoverage } from "@/modules/crm/network-coverage";

export const metadata = { title: "Network Coverage · Seeka CRM" };
export const dynamic = "force-dynamic";

export default function CrmCoveragePage() {
  return (
    <>
      <PageHeader
        title="Network Coverage"
        subtitle="Regions, territories & PIN-code → dealer mapping — the base for lead routing"
      />
      <CentralOnly what="Network coverage"><NetworkCoverage /></CentralOnly>
    </>
  );
}
