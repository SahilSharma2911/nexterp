import { CentralOnly } from "@/modules/crm/central-only";
import { PageHeader } from "@/components/page-header";
import { RoutingDashboardView } from "@/modules/crm/dashboards/routing-dashboard";
export const metadata = { title: "Lead Routing · Seeka CRM" };
export const dynamic = "force-dynamic";
export default function RoutingPage() {
  return (
    <>
      <PageHeader title="Intelligent Lead Routing" subtitle="Leads auto-assigned to the nearest eligible dealer by PIN, model interest and capacity" />
      <CentralOnly what="Lead routing"><RoutingDashboardView /></CentralOnly>
    </>
  );
}
