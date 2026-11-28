import { RackDetail } from "@/features/racks/rack-detail";

export const metadata = { title: "Rack · Seeka Motor" };

export default async function RackDetailPage(props: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await props.params;
  return <RackDetail rackId={id} />;
}
