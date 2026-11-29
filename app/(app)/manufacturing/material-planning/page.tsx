import { PageHeader } from "@/components/page-header";
import { MaterialPlanner } from "@/features/material-planning/planner";

export const metadata = { title: "Material Planning · Seeka Motor" };

export const dynamic = "force-dynamic";

export default function MaterialPlanningPage() {
  return (
    <>
      <PageHeader
        title="Material Planning"
        subtitle="Requirements, buildable quantity & shortages for a BOM"
      />
      <MaterialPlanner />
    </>
  );
}
