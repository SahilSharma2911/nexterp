import { ItemDetail } from "@/features/items/item-detail";

export const metadata = { title: "Product · Seeka Motor" };

// A finished product is an Item with operationalType FINISHED_GOOD — so the
// product detail is the exact same UI as an item, just rendered under the
// Products section (breadcrumb + self-links stay in /stock/products).
export default async function ProductDetailPage(props: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await props.params;
  return <ItemDetail itemId={id} basePath="/stock/products" />;
}
