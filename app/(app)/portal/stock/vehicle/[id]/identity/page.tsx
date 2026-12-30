import { redirect, notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getSession } from "@/lib/auth";
import { getDealerVehicleDetail } from "@/lib/services/dealer-stock";
import { PageHeader } from "@/components/page-header";
import { PortalVehicleIdentityForm } from "@/modules/portal/portal-vehicle-identity-form";

export const metadata = { title: "Vehicle details · Seeka Motor" };
export const dynamic = "force-dynamic";

export default async function PortalVehicleIdentityPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getSession();
  if (!session?.dealerId) redirect("/portal");

  const { id } = await params;
  const back = `/portal/stock/vehicle/${id}`;
  const v = await getDealerVehicleDetail(session.dealerId, id);
  if (!v) notFound();
  // Only the holder dealer edits a unit's identity (not a distributor tracking a
  // unit it sent on to one of its dealers).
  if (!v.isHolder) redirect(back);

  return (
    <>
      <div className="mb-1">
        <Link
          href={back}
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" /> {v.model}
          {v.variant ? ` · ${v.variant}` : ""}
        </Link>
      </div>
      <PageHeader
        title="Vehicle details"
        subtitle={`${v.vin} · fill in this unit's serials, battery health & registration`}
      />
      <PortalVehicleIdentityForm
        vehicleId={id}
        backHref={back}
        rtoRequired={v.rtoRequired}
        initial={{
          color: v.color,
          chassisNo: v.chassisNo,
          keyNo: v.keyNo,
          motorSerial: v.motorSerial,
          controllerSerial: v.controllerSerial,
          inverterSerial: v.inverterSerial,
          batterySerial: v.batterySerial,
          bmsSerial: v.bmsSerial,
          chargerSerial: v.chargerSerial,
          batterySoH: v.batterySoH,
          registrationNo: v.registrationNo,
          registrationStatus: v.registrationStatus,
          rtoOffice: v.rtoOffice,
          registeredAt: null,
          insurer: v.insurer,
          insurancePolicyNo: v.insurancePolicyNo,
          insuranceValidTill: v.insuranceValidTill,
        }}
      />
    </>
  );
}
