import { PageHeader } from "@/components/page-header";
import { NewButton } from "@/components/new-button";
import { RacksTable } from "@/features/racks/racks-table";

export const metadata = { title: "Racks · Seeka Motor" };

export const dynamic = "force-dynamic";

export default function RacksPage() {
  return (
    <>
      <PageHeader
        title="Racks"
        subtitle="Shelving units within your warehouses"
        actions={
          <NewButton href="/stock/racks/new" label="New Rack" area="stock" />
        }
      />
      <RacksTable />
    </>
  );
}
