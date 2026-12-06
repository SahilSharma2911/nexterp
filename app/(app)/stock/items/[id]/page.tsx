import { ItemDetail } from "@/features/items/item-detail";

export const metadata = { title: "Item · Seeka Motor" };

export default async function ItemDetailPage(props: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await props.params;
  // Item detail is tab-based and owns the movements tab (itemId-based).
  return <ItemDetail itemId={id} />;
}
