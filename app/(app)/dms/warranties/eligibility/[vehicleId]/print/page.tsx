import { notFound } from "next/navigation";
import { automatedEligibilityReport } from "@/lib/services/eligibility-report";
import { EligibilityPrintSheet } from "@/modules/dms/eligibility/eligibility-print-sheet";

export const metadata = { title: "Eligibility · Print · Seeka Motor" };
export const dynamic = "force-dynamic";

export default async function EligibilityPrintPage(props: {
  params: Promise<{ vehicleId: string }>;
}) {
  const { vehicleId } = await props.params;
  const report = await automatedEligibilityReport(vehicleId);
  if (!report) notFound();
  return <EligibilityPrintSheet r={report} />;
}
