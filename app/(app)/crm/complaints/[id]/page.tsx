import { PageHeader } from "@/components/page-header";
import { ComplaintDetailView } from "@/modules/crm/complaints/complaint-detail";
export const metadata = { title: "Complaint · Seeka CRM" };
export const dynamic = "force-dynamic";
export default async function ComplaintDetailPage(props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  return (<><PageHeader title="Complaint" subtitle="Resolution, owner and activity" /><ComplaintDetailView id={id} /></>);
}
