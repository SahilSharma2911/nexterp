import { PageHeader } from "@/components/page-header";
import { VehicleForm } from "@/modules/dms/vehicles/vehicle-form";

export const metadata = { title: "Add Vehicle · Seeka Motor" };

export default async function NewVehiclePage(props: {
  searchParams: Promise<{ itemId?: string }>;
}) {
  const { itemId } = await props.searchParams;
  return (
    <>
      <PageHeader
        title={itemId ? "Add Vehicle Unit" : "Add Vehicle"}
        subtitle={
          itemId
            ? "Register a VIN unit of this catalog model"
            : "Register an EV unit"
        }
      />
      <VehicleForm presetItemId={itemId} />
    </>
  );
}
