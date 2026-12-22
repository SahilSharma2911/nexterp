import { PageHeader } from "@/components/page-header";
import { ItemLabelsBulk } from "@/features/items/item-labels-bulk";
import { uuidList } from "@/lib/uuid";

export const metadata = { title: "Print Barcodes · Seeka Motor" };

export const dynamic = "force-dynamic";

export default async function ProductItemLabelsBulkPage({
  searchParams,
}: {
  searchParams: Promise<{ ids?: string }>;
}) {
  const { ids } = await searchParams;
  const list = uuidList(ids);
  return (
    <>
      <div className="no-print">
        <PageHeader
          title="Print barcodes"
          subtitle={
            list.length
              ? `${list.length} selected item${list.length === 1 ? "" : "s"}`
              : "All product-level items"
          }
        />
      </div>
      <ItemLabelsBulk
        ids={list}
        basePath="/stock/product-items"
        backLabel="Back to product-level items"
      />
    </>
  );
}
