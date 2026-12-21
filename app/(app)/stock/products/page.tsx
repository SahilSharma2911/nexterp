import { PageHeader } from "@/components/page-header";
import { NewButton } from "@/components/new-button";
import { ItemsTable } from "@/features/items/items-table";
import { ProductAnalytics } from "@/features/items/product-analytics";

export const metadata = { title: "Products · Seeka Motor" };

export const dynamic = "force-dynamic";

// Finished products are Items with operationalType FINISHED_GOOD — this is the
// same item data, just the finished-goods lens the manager asked for. Making a
// product = New Item → Type: Finished Good (so it keeps its barcode + every
// module connection automatically).
export default function ProductsPage() {
  return (
    <>
      <PageHeader
        title="Products"
        subtitle="Finished goods — the complete products you sell / build"
        actions={
          <NewButton
            href="/stock/products/new"
            label="New Product"
            area="stock"
          />
        }
      />
      <div className="space-y-6">
        <ProductAnalytics />
        <ItemsTable operationalType="FINISHED_GOOD" basePath="/stock/products" />
      </div>
    </>
  );
}
