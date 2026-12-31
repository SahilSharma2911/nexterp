import { PageHeader } from "@/components/page-header";
import { EditCustomerForm } from "@/modules/crm/engagement/edit-customer";
export const metadata = { title: "Edit Customer · Seeka CRM" };
export const dynamic = "force-dynamic";
export default async function EditCustomerPage(props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  return (<><PageHeader title="Edit customer" subtitle="Fix the customer's contact details" /><EditCustomerForm customerId={id} /></>);
}
