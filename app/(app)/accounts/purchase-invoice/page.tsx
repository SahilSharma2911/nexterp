import { PageHeader } from "@/components/page-header";
import { NewButton } from "@/components/new-button";
import { PurchaseInvoicesTable } from "@/features/purchase-invoice/purchase-invoices-table";

export const metadata = { title: "Purchase Invoices · Seeka Motor" };

export const dynamic = "force-dynamic";

export default function PurchaseInvoiceListPage() {
  return (
    <>
      <PageHeader
        title="Purchase Invoices"
        subtitle="Bill suppliers and post payables"
        actions={
          <NewButton
            href="/accounts/purchase-invoice/new"
            label="New Purchase Invoice"
            area="accounts"
          />
        }
      />
      <PurchaseInvoicesTable />
    </>
  );
}
