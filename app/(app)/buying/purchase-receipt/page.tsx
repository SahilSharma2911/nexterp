import { PageHeader } from "@/components/page-header";
import { NewButton } from "@/components/new-button";
import { PurchaseReceiptsTable } from "@/features/purchase-receipt/purchase-receipts-table";
import { ReceiptOverview } from "@/features/purchase-receipt/receipt-overview";
import { getReceiptOverview } from "@/lib/services/purchase-receipt";

export const metadata = { title: "Purchase Receipts · Seeka Motor" };

export const dynamic = "force-dynamic";

export default async function PurchaseReceiptListPage() {
  const overview = await getReceiptOverview();
  return (
    <>
      <PageHeader
        title="Purchase Receipts"
        subtitle="Goods receiving & inventory control"
        actions={
          <NewButton
            href="/buying/purchase-receipt/new"
            label="New Purchase Receipt"
            area="buying"
            altArea="stock"
          />
        }
      />
      <ReceiptOverview data={overview} compact />
      <PurchaseReceiptsTable />
    </>
  );
}
