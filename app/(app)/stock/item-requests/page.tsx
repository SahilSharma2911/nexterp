import { PageHeader } from "@/components/page-header";
import { NewButton } from "@/components/new-button";
import { ItemRequestsView } from "@/features/item-requests/item-requests-view";
import { StockTradeNav } from "@/features/stock-trade/stock-trade-nav";

export const metadata = { title: "Stock Trade · Requests · Seeka Motor" };

export const dynamic = "force-dynamic";

export default function ItemRequestsPage() {
  return (
    <>
      <PageHeader
        title="Stock Trade"
        subtitle="Requests — every incoming ask (manufacturing, dealer / distributor, customer) in one queue"
        actions={<NewButton href="/stock/item-requests/new" label="New Request" area="stock" />}
      />
      <StockTradeNav />
      <ItemRequestsView />
    </>
  );
}
