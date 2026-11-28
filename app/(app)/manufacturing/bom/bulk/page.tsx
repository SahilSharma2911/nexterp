import { PageHeader } from "@/components/page-header";
import { BulkBomUpload } from "@/features/bom/bulk-upload";

export const metadata = { title: "Bulk BOM Upload · Seeka Motor" };

export const dynamic = "force-dynamic";

export default function BulkBomPage() {
  return (
    <>
      <PageHeader
        title="Bulk BOM Upload"
        subtitle="Create many BOMs at once from a CSV / spreadsheet"
      />
      <BulkBomUpload />
    </>
  );
}
