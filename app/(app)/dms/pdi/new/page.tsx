import { PageHeader } from "@/components/page-header";
import { PdiNewForm } from "@/modules/dms/pdi/pdi-new-form";

export const metadata = { title: "New PDI · Seeka Motor" };

export const dynamic = "force-dynamic";

export default async function NewPdiPage({
  searchParams,
}: {
  searchParams: Promise<{ vehicle?: string }>;
}) {
  const { vehicle } = await searchParams;
  return (
    <>
      <PageHeader
        title="New Pre-Delivery Inspection"
        subtitle="Open a PDI against a vehicle"
      />
      <PdiNewForm prefillVehicleId={vehicle} />
    </>
  );
}
