import { PageHeader } from "@/components/page-header";
import { getSession } from "@/lib/auth";
import { sessionCanWrite } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { automatedEligibilityReport } from "@/lib/services/eligibility-report";
import { EligibilityReport } from "@/modules/dms/warranties/eligibility-report";
import { EligibilityVehiclePicker } from "@/modules/dms/eligibility/eligibility-vehicle-picker";

export const metadata = { title: "Automated Eligibility Check · Seeka Motor" };
export const dynamic = "force-dynamic";

export default async function EligibilityPage(props: {
  searchParams: Promise<{ vehicle?: string }>;
}) {
  const sp = await props.searchParams;
  // Only build a report once a specific vehicle is chosen — never default to a
  // random car. No selection → show the picker/runner.
  const [report, session] = await Promise.all([
    sp.vehicle ? automatedEligibilityReport(sp.vehicle) : Promise.resolve(null),
    getSession(),
  ]);
  const canWrite = !!session && sessionCanWrite(session, "dms");

  // No vehicle selected (or it has no active coverage) — show the runner so the
  // user picks a vehicle first, then runs the check.
  if (!report) {
    return (
      <>
        <PageHeader
          title="Automated Eligibility Check (EV)"
          subtitle="Pick a vehicle to validate its warranty eligibility — coverage, mileage, battery health & service history — before raising a claim."
        />
        <EligibilityVehiclePicker />
      </>
    );
  }

  // Link to the actual warranty registration for this vehicle, if one exists.
  const reg = await prisma.warrantyRegistration.findFirst({
    where: { vehicleId: report.vehicle.id, status: "ACTIVE" },
    orderBy: { createdAt: "desc" },
    select: { id: true },
  });

  return (
    <EligibilityReport
      r={report}
      canWrite={canWrite}
      registrationHref={reg ? `/dms/warranties/registrations/${reg.id}` : undefined}
    />
  );
}
