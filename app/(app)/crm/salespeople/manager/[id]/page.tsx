import { PageHeader } from "@/components/page-header";
import { ManagerDetailView } from "@/modules/crm/salespeople/manager-detail";

export const metadata = { title: "Sales Manager · Seeka CRM" };
export const dynamic = "force-dynamic";

export default async function SalesManagerPage(props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  return (
    <>
      <PageHeader title="Sales manager" subtitle="Their dealers against this month's targets, and what's waiting on them" />
      <ManagerDetailView id={id} />
    </>
  );
}
