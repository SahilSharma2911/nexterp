import { PageHeader } from "@/components/page-header";
import { PlansTable } from "@/features/production-plans/plans-table";

export const metadata = { title: "Production Plans · Seeka Motor" };

export const dynamic = "force-dynamic";

export default function ProductionPlansPage() {
  return (
    <>
      <PageHeader
        title="Production Plans"
        subtitle="Schedule finished goods, check materials, and raise work orders"
      />
      <PlansTable />
    </>
  );
}
