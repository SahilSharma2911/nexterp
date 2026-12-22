import { ItemDetail } from "@/features/items/item-detail";

export const metadata = { title: "Product-level Item · Seeka Motor" };

// Same detail UI as an item, rendered under the Product-level Items section.
export default async function ProductItemDetailPage(props: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await props.params;
  return <ItemDetail itemId={id} basePath="/stock/product-items" />;
}
