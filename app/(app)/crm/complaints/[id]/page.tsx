import { PageHeader } from "@/components/page-header";
import { ComplaintDetailView } from "@/modules/crm/complaints/complaint-detail";
export const metadata = { title: "Support Ticket · Seeka CRM" };
export const dynamic = "force-dynamic";
export default async function ComplaintDetailPage(props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  return (<><PageHeader title="Support ticket" subtitle="Status, SLA, owner and the full activity trail" /><ComplaintDetailView id={id} /></>);
}
