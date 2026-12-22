import { PageHeader } from "@/components/page-header";
import { NewButton } from "@/components/new-button";
import { ItemsTable } from "@/features/items/items-table";

export const metadata = { title: "Product-level Items · Seeka Motor" };

export const dynamic = "force-dynamic";

// Product-level items are a separate catalogue tier (ItemLevel.PRODUCT) that
// associate to a finished Product and trace up to a Central item. Same Item
// form/table, opened in product-item mode via basePath + the itemLevel filter.
export default function ProductItemsPage() {
  return (
    <>
      <PageHeader
        title="Product-level Items"
        subtitle="Items defined at the product level — each can be associated to a finished Product and a Central master item"
        actions={
          <NewButton
            href="/stock/product-items/new"
            label="New Product-level Item"
            area="stock"
          />
        }
      />
      <div className="space-y-6">
        <ItemsTable itemLevel="PRODUCT" basePath="/stock/product-items" />
      </div>
    </>
  );
}
