import { PageHeader } from "@/components/page-header";
import { NetworkAnalyticsView } from "@/modules/crm/insights/network-view";
export const metadata = { title: "Network Analytics · Seeka CRM" };
export const dynamic = "force-dynamic";
export default function NetworkAnalyticsPage() {
  return (<><PageHeader title="Network Analytics" subtitle="How the whole dealer network is doing — funnel, dealer ranking, regions, cities and sources" /><NetworkAnalyticsView /></>);
}
