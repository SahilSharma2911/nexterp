import Link from "next/link";
import { Printer } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { NewButton } from "@/components/new-button";
import { Button } from "@/components/ui/button";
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
          <div className="flex items-center gap-2">
            <Button asChild variant="outline">
              <Link href="/stock/items/labels">
                <Printer className="size-4" />
                Print barcodes
              </Link>
            </Button>
            <NewButton
              href="/stock/items/new?type=FINISHED_GOOD"
              label="New Product"
              area="stock"
            />
          </div>
        }
      />
      <div className="space-y-6">
        <ProductAnalytics />
        <ItemsTable operationalType="FINISHED_GOOD" basePath="/stock/products" />
      </div>
    </>
  );
}
