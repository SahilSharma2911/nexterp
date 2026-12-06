import { PageHeader } from "@/components/page-header";
import { NewButton } from "@/components/new-button";
import { PurchaseReceiptsTable } from "@/features/purchase-receipt/purchase-receipts-table";
import { ReceiptOverview } from "@/features/purchase-receipt/receipt-overview";
import { ReceiptBreakdowns } from "@/features/purchase-receipt/receipt-breakdowns";
import {
  getReceiptOverview,
  getReceiptBreakdowns,
} from "@/lib/services/purchase-receipt";

export const metadata = { title: "Purchase Receipts · Seeka Motor" };

export const dynamic = "force-dynamic";

export default async function PurchaseReceiptListPage() {
  const [overview, breakdowns] = await Promise.all([
    getReceiptOverview(),
    getReceiptBreakdowns(),
  ]);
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
          />
        }
      />
      <ReceiptOverview data={overview} />
      <ReceiptBreakdowns
        bySupplier={breakdowns.bySupplier}
        byWarehouse={breakdowns.byWarehouse}
      />
      <PurchaseReceiptsTable />
    </>
  );
}
