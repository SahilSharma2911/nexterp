import { PageHeader } from "@/components/page-header";
import { AddCustomer } from "@/modules/crm/customers/add-customer";

export const metadata = { title: "Add Customer · Seeka CRM" };

export default function AddCustomerPage() {
  return (
    <>
      <PageHeader title="Add customer" subtitle="A buyer ready to purchase — add one, or import a list from a CSV" />
      <AddCustomer />
    </>
  );
}
