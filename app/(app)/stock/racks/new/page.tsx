import { PageHeader } from "@/components/page-header";
import { RackForm } from "@/features/racks/rack-form";

export const metadata = { title: "New Rack · Seeka Motor" };

export default async function NewRackPage(props: {
  searchParams: Promise<{ warehouseId?: string }>;
}) {
  const { warehouseId } = await props.searchParams;
  return (
    <>
      <PageHeader title="New Rack" subtitle="Add a rack to a warehouse" />
      <RackForm defaultWarehouseId={warehouseId} />
    </>
  );
}
