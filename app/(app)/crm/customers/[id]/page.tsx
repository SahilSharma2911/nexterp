import { PageHeader } from "@/components/page-header";
import { Customer360View } from "@/modules/crm/engagement/customer-360";
export const metadata = { title: "Customer 360 · Seeka CRM" };
export const dynamic = "force-dynamic";
export default async function Customer360Page(props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  return (<><PageHeader title="Customer 360" subtitle="Everything about this customer across the network" /><Customer360View customerId={id} /></>);
}
