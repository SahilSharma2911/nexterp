import { PageHeader } from "@/components/page-header";
import { NewButton } from "@/components/new-button";
import { PlansTable } from "@/features/production-plans/plans-table";
import { PlanAnalytics } from "@/features/production-plans/plan-analytics";
import { productionPlanStats } from "@/lib/services/production-plans";

export const metadata = { title: "Production Plans · Seeka Motor" };

export const dynamic = "force-dynamic";

export default async function ProductionPlansPage() {
  const stats = await productionPlanStats();
  return (
    <>
      <PageHeader
        title="Production Plans"
        subtitle="Schedule finished goods, check materials, and raise work orders"
        actions={
          <NewButton
            href="/manufacturing/production-plans/new"
            label="New Plan"
            area="manufacturing"
          />
        }
      />
      <PlanAnalytics stats={stats} />
      <PlansTable />
    </>
  );
}
