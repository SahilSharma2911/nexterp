import { PageHeader } from "@/components/page-header";
import { getLocationTree } from "@/lib/services/locations";
import { WarehouseAnalytics } from "@/features/warehouses/warehouse-analytics";
import { LocationGrid } from "@/features/locations/location-grid";

export const metadata = { title: "Warehouses · Seeka Motor" };

export const dynamic = "force-dynamic";

export default async function WarehousesPage() {
  const data = await getLocationTree();
  return (
    <>
      <PageHeader
        title="Warehouses"
        subtitle="Warehouses, racks & bins in one place"
      />
      <div className="space-y-6">
        <WarehouseAnalytics />
        <LocationGrid data={data} />
      </div>
    </>
  );
}
