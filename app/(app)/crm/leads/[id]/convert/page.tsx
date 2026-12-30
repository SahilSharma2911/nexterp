import { PageHeader } from "@/components/page-header";
import { ConvertLeadForm } from "@/modules/crm/leads/convert-lead";
export const metadata = { title: "Convert to Customer · Seeka CRM" };
export const dynamic = "force-dynamic";
export default async function ConvertLeadPage(props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  return (<><PageHeader title="Convert to customer" subtitle="Confirm the details, then this lead is listed under Customers" /><ConvertLeadForm leadId={id} /></>);
}
