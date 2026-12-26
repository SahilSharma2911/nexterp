import { DealerReturnDetail } from "@/features/distribution/dealer-return-detail";

export const metadata = { title: "Dealer Return · Seeka Motor" };

export default async function DealerReturnDetailPage(props: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await props.params;
  return <DealerReturnDetail id={id} />;
}
