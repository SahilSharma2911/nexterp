import { redirect, notFound } from "next/navigation";
import { getSession } from "@/lib/auth";
import { getDealerVehicleDetail } from "@/lib/services/dealer-stock";
import { getVehiclePackingSlip } from "@/lib/services/vehicles";
import { PackingSlipSheet } from "@/modules/dms/vehicles/packing-slip-sheet";

export const metadata = { title: "Packing Slip · Seeka Motor" };
export const dynamic = "force-dynamic";

export default async function PortalPackingSlipPage(props: {
  params: Promise<{ id: string }>;
}) {
  const session = await getSession();
  if (!session?.dealerId) redirect("/portal");

  const { id } = await props.params;
  // Tenant gate: the dealer/distributor must have this unit in its network.
  const scoped = await getDealerVehicleDetail(session.dealerId, id);
  if (!scoped) notFound();
  const data = await getVehiclePackingSlip(id);
  if (!data) notFound();

  return (
    <PackingSlipSheet vin={data.vin} data={data} backHref={`/portal/stock/vehicle/${id}`} />
  );
}
