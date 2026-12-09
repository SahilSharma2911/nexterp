import { PageHeader } from "@/components/page-header";
import { EligibilityRunner } from "@/modules/dms/eligibility/eligibility-runner";

export const metadata = { title: "Warranty Eligibility · Seeka Motor" };
export const dynamic = "force-dynamic";

export default function EligibilityPage() {
  return (
    <>
      <PageHeader
        title="Warranty Eligibility"
        subtitle="Check a vehicle/component against its coverage — the result is saved"
      />
      <EligibilityRunner />
    </>
  );
}
