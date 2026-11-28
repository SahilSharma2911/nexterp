import { PageHeader } from "@/components/page-header";
import { ItemImport } from "@/features/items/item-import";

export const metadata = { title: "Import Items · Seeka Motor" };

export const dynamic = "force-dynamic";

export default function ItemImportPage() {
  return (
    <>
      <PageHeader
        title="Import Items"
        subtitle="Bulk create / update items from a CSV"
      />
      <ItemImport />
    </>
  );
}
