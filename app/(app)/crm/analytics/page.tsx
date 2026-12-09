import { PageHeader } from "@/components/page-header";
import { CrmAnalyticsView } from "@/modules/crm/analytics/analytics-view";
export const metadata = { title: "CRM Analytics · Seeka CRM" };
export const dynamic = "force-dynamic";
export default function CrmAnalyticsPage() {
  return (<><PageHeader title="CRM Analytics" subtitle="Lead funnel, temperature & source attribution" /><CrmAnalyticsView /></>);
}
