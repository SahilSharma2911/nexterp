import { getTradeAnalytics } from "@/lib/services/trade-analytics";
import { PageHeader } from "@/components/page-header";
import { TradeDashboard } from "@/features/trade/trade-dashboard";

export const metadata = { title: "Trade Dashboard · Seeka Motor" };
export const dynamic = "force-dynamic";

export default async function TradeDashboardPage() {
  const data = await getTradeAnalytics();
  return (
    <>
      <PageHeader
        title="Trade Dashboard"
        subtitle="Owner overview of buying & selling — suppliers, customers, orders and money"
      />
      <TradeDashboard data={data} />
    </>
  );
}
