import { PageHeader } from "@/components/page-header";
import { OemMappings } from "@/modules/dms/oem-claims/oem-mappings";

export const metadata = { title: "OEM Mapping · Seeka Motor" };
export const dynamic = "force-dynamic";

export default function OemMappingPage() {
  return (
    <>
      <PageHeader
        title="OEM Mapping"
        subtitle="Which OEM/supplier is responsible for each component's warranty"
      />
      <OemMappings />
    </>
  );
}
