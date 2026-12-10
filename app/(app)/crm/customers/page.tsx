import { PageHeader } from "@/components/page-header";
import { CustomersView } from "@/modules/crm/customers/customers-view";
export const metadata = { title: "Customers · Seeka CRM" };
export const dynamic = "force-dynamic";
export default function CrmCustomersPage() {
  return (<><PageHeader title="Customers" subtitle="Everyone in the CRM — open a Customer 360" /><CustomersView /></>);
}
