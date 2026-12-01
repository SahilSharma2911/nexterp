import { PageHeader } from "@/components/page-header";
import { getLocationTree } from "@/lib/services/locations";
import { LocationTree } from "@/features/locations/location-tree";

export const metadata = { title: "Locations · Seeka Motor" };

export const dynamic = "force-dynamic";

export default async function LocationsPage() {
  const data = await getLocationTree();
  return (
    <>
      <PageHeader
        title="Locations"
        subtitle="Warehouses, racks & bins in one place"
      />
      <LocationTree data={data} />
    </>
  );
}
