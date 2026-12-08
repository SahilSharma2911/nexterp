import { PageHeader } from "@/components/page-header";
import { ManufacturingDashboard } from "@/features/dashboards/manufacturing-dashboard";
import { workOrderStats } from "@/lib/services/work-order";
import {
  productionPlanStats,
} from "@/lib/services/production-plans";
import {
  listMaterialPlanRuns,
  summarisePlanRuns,
} from "@/lib/services/material-planning";
import { getFinishedGoods } from "@/lib/services/finished-goods";
import { listBuildRequests } from "@/lib/services/allocation";

export const metadata = { title: "Manufacturing · Seeka Motor" };
export const dynamic = "force-dynamic";

export default async function ManufacturingDashboardPage() {
  const [wo, plans, runs, fg, builds] = await Promise.all([
    workOrderStats(),
    productionPlanStats(),
    listMaterialPlanRuns(),
    getFinishedGoods(),
    listBuildRequests(),
  ]);
  const planRuns = summarisePlanRuns(runs);
  const shortages = runs
    .filter((r) => r.anyNetShortage)
    .sort((a, b) => b.totalNetShortageValue - a.totalNetShortageValue)
    .slice(0, 6)
    .map((r) => ({
      id: r.id,
      label: r.bomName,
      code: r.finishedItemCode,
      value: r.totalNetShortageValue,
    }));
  const sent = builds.filter((b) => b.sentAt).length;

  return (
    <>
      <PageHeader
        title="Manufacturing"
        subtitle="Production pipeline, material shortages, build demand & finished goods"
      />
      <ManufacturingDashboard
        d={{
          wo,
          plans,
          planRuns: { mustProcure: planRuns.mustProcure, valueToProcure: planRuns.valueToProcure },
          shortages,
          buildRequests: {
            total: builds.length,
            unitsToBuild: builds.reduce((s, b) => s + b.shortfall, 0),
            awaiting: builds.length - sent,
          },
          finishedGoods: {
            total: fg.length,
            inStock: fg.filter((p) => p.totalAvailable > 0).length,
            top: fg
              .filter((p) => p.totalAvailable > 0)
              .sort((a, b) => b.totalAvailable - a.totalAvailable)
              .slice(0, 5)
              .map((p) => ({ itemId: p.itemId, name: p.itemName, available: p.totalAvailable })),
          },
        }}
      />
    </>
  );
}
