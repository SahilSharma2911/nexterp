import { PageHeader } from "@/components/page-header";
import { NewButton } from "@/components/new-button";
import { SalesInvoicesTable } from "@/features/sales-invoice/sales-invoices-table";

export const metadata = { title: "Sales Invoices · Seeka Motor" };

export const dynamic = "force-dynamic";

export default function SalesInvoiceListPage() {
  return (
    <>
      <PageHeader
        title="Sales Invoices"
        subtitle="Bill customers and post receivables"
        actions={
          <NewButton
            href="/accounts/sales-invoice/new"
            label="New Sales Invoice"
            area="accounts"
          />
        }
      />
      <SalesInvoicesTable />
    </>
  );
}
