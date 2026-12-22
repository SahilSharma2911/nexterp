import { PageHeader } from "@/components/page-header";
import { ItemForm } from "@/features/items/item-form";

export const metadata = { title: "New Product-level Item · Seeka Motor" };

// Product-level item = an Item with itemLevel PRODUCT. Same form as a central
// item (keeps every barcode + module connection), opened in product-item mode
// via basePath — the tier is locked to PRODUCT and the association pickers show.
export default function NewProductItemPage() {
  return (
    <>
      <PageHeader
        title="New Product-level Item"
        subtitle="Add an item at the product level and associate it to one or more finished Products"
      />
      <ItemForm basePath="/stock/product-items" />
    </>
  );
}
