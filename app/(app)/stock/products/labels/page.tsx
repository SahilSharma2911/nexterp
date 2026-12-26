import { PageHeader } from "@/components/page-header";
import { ItemLabelsBulk } from "@/features/items/item-labels-bulk";
import { uuidList } from "@/lib/uuid";

export const metadata = { title: "Print Product Barcodes · Seeka Motor" };

export const dynamic = "force-dynamic";

export default async function ProductLabelsPage({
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
          title="Print product barcodes"
          subtitle={
            list.length
              ? `${list.length} selected product${list.length === 1 ? "" : "s"}`
              : "All finished products"
          }
        />
      </div>
      <ItemLabelsBulk
        ids={list}
        basePath="/stock/products"
        backLabel="Back to products"
      />
    </>
  );
}
