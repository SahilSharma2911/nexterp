import { PageHeader } from "@/components/page-header";
import { LeadDetailView } from "@/modules/crm/leads/lead-detail";

export const metadata = { title: "Lead · Seeka CRM" };
export const dynamic = "force-dynamic";

export default async function LeadDetailPage(props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  return (
    <>
      <PageHeader title="Lead" subtitle="Customer, assignment & pipeline status" />
      <LeadDetailView leadId={id} />
    </>
  );
}
