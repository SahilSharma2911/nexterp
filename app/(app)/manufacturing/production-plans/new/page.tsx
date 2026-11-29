import { PageHeader } from "@/components/page-header";
import { PlanForm } from "@/features/production-plans/plan-form";

export const metadata = { title: "New Production Plan · Seeka Motor" };

export default function NewPlanPage() {
  return (
    <>
      <PageHeader
        title="New Production Plan"
        subtitle="List finished goods to build; material needs are computed automatically"
      />
      <PlanForm />
    </>
  );
}
