import { PageHeader } from "@/components/page-header";
import { VehicleForm } from "@/modules/dms/vehicles/vehicle-form";

export const metadata = { title: "Register Finished-Good Unit · Seeka Motor" };
export const dynamic = "force-dynamic";

// Manual, detailed single-unit entry: register an already-built finished good
// as a vehicle with the full identity the lifecycle needs (VIN, serials,
// battery, colour, chassis, RTO & insurance). Enters as IN_STOCK.
export default async function RegisterVehiclePage(props: {
  searchParams: Promise<{ itemId?: string }>;
}) {
  const { itemId } = await props.searchParams;
  return (
    <>
      <PageHeader
        title="Add an existing finished good"
        subtitle="Register one already-built unit with full details — VIN, serials, battery, colour, chassis, RTO & insurance. It enters the lifecycle as In-Stock."
      />
      <VehicleForm presetItemId={itemId} />
    </>
  );
}
