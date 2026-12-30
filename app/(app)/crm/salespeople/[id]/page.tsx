import { PageHeader } from "@/components/page-header";
import { SalespersonDetailView } from "@/modules/crm/salespeople/salesperson-detail";

export const metadata = { title: "Salesperson · Seeka CRM" };
export const dynamic = "force-dynamic";

export default async function SalespersonPage(props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  return (
    <>
      <PageHeader title="Salesperson" subtitle="Performance, pipeline and recent work" />
      <SalespersonDetailView id={id} />
    </>
  );
}
