import { ItemRequestDetail } from "@/features/item-requests/item-request-detail";

export const metadata = { title: "Item Request · Seeka Motor" };

export const dynamic = "force-dynamic";

export default async function ItemRequestPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <ItemRequestDetail id={id} />;
}
