import { PageHeader } from "@/components/page-header";
import { ItemLabelsBulk } from "@/features/items/item-labels-bulk";

export const metadata = { title: "Print Item Barcodes · Seeka Motor" };

export const dynamic = "force-dynamic";

export default async function ItemLabelsPage({
  searchParams,
}: {
  searchParams: Promise<{ ids?: string }>;
}) {
  const { ids } = await searchParams;
  const list = (ids ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  return (
    <>
      <div className="no-print">
        <PageHeader
          title="Print Item Barcodes"
          subtitle={
            list.length
              ? `${list.length} selected item${list.length === 1 ? "" : "s"}`
              : "All stock items"
          }
        />
      </div>
      <ItemLabelsBulk ids={list} />
    </>
  );
}
