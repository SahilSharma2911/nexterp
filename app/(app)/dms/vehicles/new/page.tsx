import { PageHeader } from "@/components/page-header";
import { BulkVehicleForm } from "@/modules/dms/vehicles/bulk-vehicle-form";

export const metadata = { title: "Add Vehicles · Seeka Motor" };

export default async function NewVehiclePage(props: {
  // `items` = comma-separated finished-good ids (from the Finished Goods picker);
  // legacy `itemId` = a single model preselected.
  searchParams: Promise<{ items?: string; itemId?: string }>;
}) {
  const { items, itemId } = await props.searchParams;
  const presetItemIds = (items ?? itemId ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  return (
    <>
      <PageHeader
        title="Add Vehicle Units"
        subtitle="Register finished-good units in bulk — pick models & quantities; each unit gets an auto VIN"
      />
      <BulkVehicleForm presetItemIds={presetItemIds} />
    </>
  );
}
