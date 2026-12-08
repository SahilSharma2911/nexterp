import { PageHeader } from "@/components/page-header";
import { MaterialPlanner } from "@/features/material-planning/planner";
import { MaterialPlanningAnalytics } from "@/features/material-planning/planning-analytics";
import {
  listMaterialPlanRuns,
  summarisePlanRuns,
} from "@/lib/services/material-planning";

export const metadata = { title: "Material Planning · Seeka Motor" };

export const dynamic = "force-dynamic";

export default async function MaterialPlanningPage() {
  const stats = summarisePlanRuns(await listMaterialPlanRuns());
  return (
    <>
      <PageHeader
        title="Material Planning"
        subtitle="Requirements, buildable quantity & shortages for a BOM"
      />
      <MaterialPlanningAnalytics {...stats} />
      <MaterialPlanner />
    </>
  );
}
