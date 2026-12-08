import { PageHeader } from "@/components/page-header";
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
      />
      <PlanAnalytics stats={stats} />
      <PlansTable />
    </>
  );
}
