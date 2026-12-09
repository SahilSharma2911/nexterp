import { PageHeader } from "@/components/page-header";
import { PerformanceView } from "@/modules/crm/performance/performance-view";
export const metadata = { title: "Dealer Performance · Seeka CRM" };
export const dynamic = "force-dynamic";
export default function CrmPerformancePage() {
  return (<><PageHeader title="Dealer Performance" subtitle="Leads, conversion, test drives, bookings & targets across the network" /><PerformanceView /></>);
}
