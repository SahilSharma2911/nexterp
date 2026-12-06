import { PageHeader } from "@/components/page-header";
import { PlanForm } from "@/features/production-plans/plan-form";

export const metadata = { title: "Edit Production Plan · Seeka Motor" };
export const dynamic = "force-dynamic";

export default async function EditPlanPage(props: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await props.params;
  return (
    <>
      <PageHeader title="Edit Production Plan" subtitle="Draft" />
      <PlanForm planId={id} />
    </>
  );
}
