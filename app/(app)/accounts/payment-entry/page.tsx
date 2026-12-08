import { PageHeader } from "@/components/page-header";
import { NewButton } from "@/components/new-button";
import { PaymentEntriesTable } from "@/features/payment-entry/payment-entries-table";

export const metadata = { title: "Payment Entries · Seeka Motor" };

export const dynamic = "force-dynamic";

export default function PaymentEntryListPage() {
  return (
    <>
      <PageHeader
        title="Payment Entries"
        subtitle="Receipts from customers and payments to suppliers"
        actions={
          <NewButton
            href="/accounts/payment-entry/new"
            label="New Payment Entry"
            area="accounts"
          />
        }
      />
      <PaymentEntriesTable />
    </>
  );
}
