import { StorageBinDetail } from "@/features/storage-bins/storage-bin-detail";

export const metadata = { title: "Bin · Seeka Motor" };

export default async function BinDetailPage(props: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await props.params;
  return <StorageBinDetail binId={id} />;
}
