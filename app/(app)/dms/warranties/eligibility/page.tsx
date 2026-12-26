import { PageHeader } from "@/components/page-header";
import { getSession } from "@/lib/auth";
import { sessionCanWrite } from "@/lib/permissions";
import { automatedEligibilityReport } from "@/lib/services/eligibility-report";
import { EligibilityReport } from "@/modules/dms/warranties/eligibility-report";
import { EligibilityRunner } from "@/modules/dms/eligibility/eligibility-runner";

export const metadata = { title: "Automated Eligibility Check · Seeka Motor" };
export const dynamic = "force-dynamic";

export default async function EligibilityPage(props: {
  searchParams: Promise<{ vehicle?: string }>;
}) {
  const sp = await props.searchParams;
  const [report, session] = await Promise.all([
    automatedEligibilityReport(sp.vehicle),
    getSession(),
  ]);
  const canWrite = !!session && sessionCanWrite(session, "dms");

  // No vehicle with active coverage yet — fall back to the interactive runner.
  if (!report) {
    return (
      <>
        <PageHeader
          title="Automated Eligibility Check (EV)"
          subtitle="System validates warranty eligibility based on multiple OEM criteria before claim creation."
        />
        <EligibilityRunner />
      </>
    );
  }

  return <EligibilityReport r={report} canWrite={canWrite} />;
}
