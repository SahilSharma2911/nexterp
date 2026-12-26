import { PageHeader } from "@/components/page-header";
import { ItemForm } from "@/features/items/item-form";

export const metadata = { title: "New Product · Seeka Motor" };

// A finished product is an Item with operationalType FINISHED_GOOD. Same form as
// an item (so it keeps every barcode + module connection), opened in product
// mode via basePath — the type is locked to "Finished product" and the labels
// read "Product".
export default function NewProductPage() {
  return (
    <>
      <PageHeader
        title="New Product"
        subtitle="Add a finished product you sell / build"
      />
      <ItemForm basePath="/stock/products" />
    </>
  );
}
