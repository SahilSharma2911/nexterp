import { PageHeader } from "@/components/page-header";
import { NewButton } from "@/components/new-button";
import { StorageBinsTable } from "@/features/storage-bins/storage-bins-table";

export const metadata = { title: "Bins · Seeka Motor" };

export const dynamic = "force-dynamic";

export default async function BinsPage(props: {
  searchParams: Promise<{ rackId?: string; warehouseId?: string }>;
}) {
  const { rackId, warehouseId } = await props.searchParams;
  return (
    <>
      <PageHeader
        title="Bins"
        subtitle="Storage locations on your racks"
        actions={
          <NewButton href="/stock/bins/new" label="New Bin" area="stock" />
        }
      />
      <StorageBinsTable initialRackId={rackId} initialWarehouseId={warehouseId} />
    </>
  );
}
