import { PageHeader } from "@/components/page-header";
import { DealerAnalyticsView } from "@/modules/crm/insights/dealer-view";
export const metadata = { title: "Dealer Analytics · Seeka CRM" };
export const dynamic = "force-dynamic";
export default async function DealerAnalyticsPage({ searchParams }: { searchParams: Promise<{ dealer?: string }> }) {
  const { dealer } = await searchParams;
  return (<><PageHeader title="Dealer Analytics" subtitle="One dealership — its funnel, monthly targets, salespeople, bookings and tickets" /><DealerAnalyticsView initialDealer={dealer ?? ""} /></>);
}
