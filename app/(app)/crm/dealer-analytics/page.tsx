import { PageHeader } from "@/components/page-header";
import { DealerAnalyticsPage } from "@/modules/crm/insights/dealer-analytics-page";
export const metadata = { title: "Dealer Analytics · Seeka CRM" };
export const dynamic = "force-dynamic";
export default function DealerAnalytics() {
  return (
    <>
      <PageHeader title="Dealer Analytics" subtitle="Every dealership at a glance — open one for its funnel, targets, salespeople, bookings and tickets" />
      <DealerAnalyticsPage />
    </>
  );
}
