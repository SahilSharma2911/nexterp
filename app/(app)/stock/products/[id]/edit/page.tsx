import { PageHeader } from "@/components/page-header";
import { ItemForm } from "@/features/items/item-form";

export const metadata = { title: "Edit Product · Seeka Motor" };

export default async function EditProductPage(props: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await props.params;
  return (
    <>
      <PageHeader title="Edit Product" subtitle="Update the finished product" />
      <ItemForm itemId={id} basePath="/stock/products" />
    </>
  );
}
