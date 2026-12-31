import { notFound } from "next/navigation";
import { getVehiclePackingSlip } from "@/lib/services/vehicles";
import { PackingSlipSheet } from "@/modules/dms/vehicles/packing-slip-sheet";

export const metadata = { title: "Packing Slip · Seeka Motor" };
export const dynamic = "force-dynamic";

export default async function PackingSlipPage(props: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await props.params;
  const data = await getVehiclePackingSlip(id);
  if (!data) notFound();
  return <PackingSlipSheet vin={data.vin} data={data} backHref={`/dms/vehicles/${id}`} />;
}
