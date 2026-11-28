import { PageHeader } from "@/components/page-header";
import { RackForm } from "@/features/racks/rack-form";

export const metadata = { title: "Edit Rack · Seeka Motor" };

export default async function EditRackPage(props: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await props.params;
  return (
    <>
      <PageHeader title="Edit Rack" subtitle="Update the rack" />
      <RackForm rackId={id} />
    </>
  );
}
