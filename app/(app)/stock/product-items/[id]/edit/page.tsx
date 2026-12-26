import { PageHeader } from "@/components/page-header";
import { ItemForm } from "@/features/items/item-form";

export const metadata = { title: "Edit Product-level Item · Seeka Motor" };

export default async function EditProductItemPage(props: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await props.params;
  return (
    <>
      <PageHeader title="Edit Product-level Item" subtitle="Update this product-level item" />
      <ItemForm itemId={id} basePath="/stock/product-items" />
    </>
  );
}
