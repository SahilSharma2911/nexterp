import { redirect } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, ChevronRight, ShieldCheck } from "lucide-react";
import { getSession } from "@/lib/auth";
import { getDealerVehicleDetail } from "@/lib/services/dealer-stock";
import {
  getDealerWarranties,
  getRegistrationIdForVehicle,
} from "@/lib/services/portal-warranties";
import { automatedEligibilityReport } from "@/lib/services/eligibility-report";
import { EligibilityReport } from "@/modules/dms/warranties/eligibility-report";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";

export const metadata = { title: "Eligibility Check · Seeka Motor" };
export const dynamic = "force-dynamic";

export default async function PortalEligibilityPage({
  searchParams,
}: {
  searchParams: Promise<{ vehicle?: string }>;
}) {
  const session = await getSession();
  if (!session?.dealerId) redirect("/portal");
  const { vehicle: vehicleId } = await searchParams;

  // A specific vehicle chosen → run the check (scoped to the dealer's own unit).
  if (vehicleId) {
    const v = await getDealerVehicleDetail(session.dealerId, vehicleId);
    if (!v) redirect("/portal/warranties/eligibility");
    const [report, regId] = await Promise.all([
      automatedEligibilityReport(vehicleId),
      getRegistrationIdForVehicle(session.dealerId, vehicleId),
    ]);

    const back = (
      <div className="mb-1">
        <Link
          href="/portal/warranties/eligibility"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" /> Check another vehicle
        </Link>
      </div>
    );

    if (!report) {
      return (
        <>
          {back}
          <PageHeader title="Eligibility check" subtitle={`${v.model} · ${v.vin}`} />
          <Card>
            <CardContent className="py-10 text-center text-sm text-muted-foreground">
              No active warranty coverage to check on this vehicle yet.
            </CardContent>
          </Card>
        </>
      );
    }

    return (
      <>
        {back}
        <EligibilityReport
          r={report}
          canWrite={false}
          basePath="/portal/warranties"
          basePathLabel="Warranties"
          newCheckHref="/portal/warranties/eligibility"
          printHref={null}
          vehicleHref={`/portal/stock/vehicle/${vehicleId}`}
          registrationHref={regId ? `/portal/warranties/${regId}` : undefined}
        />
      </>
    );
  }

  // No vehicle picked — list the dealer's registered vehicles to check.
  const rows = await getDealerWarranties(session.dealerId);

  return (
    <>
      <div className="mb-1">
        <Link
          href="/portal/warranties"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" /> Warranties
        </Link>
      </div>
      <PageHeader
        title="Check eligibility"
        subtitle="Validate a vehicle's warranty eligibility — coverage, mileage & battery health — before a claim."
      />

      {rows.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-12 text-center text-sm text-muted-foreground">
            <ShieldCheck className="size-8 text-muted-foreground/40" />
            No warranties yet — a vehicle is eligible to check once you&apos;ve delivered it.
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="p-0">
            <ul className="divide-y">
              {rows.map((r) => (
                <li key={r.id}>
                  <Link
                    href={`/portal/warranties/eligibility?vehicle=${r.vehicleId}`}
                    className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-muted/40"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium">
                        {r.model}
                        {r.variant ? ` · ${r.variant}` : ""}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {r.vin}
                        {r.customerName ? ` · ${r.customerName}` : ""}
                      </p>
                    </div>
                    <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                  </Link>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
    </>
  );
}
