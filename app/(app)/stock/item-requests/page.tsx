import { PageHeader } from "@/components/page-header";
import { NewButton } from "@/components/new-button";
import { ItemRequestsView } from "@/features/item-requests/item-requests-view";

export const metadata = { title: "Item Requests · Seeka Motor" };

export const dynamic = "force-dynamic";

export default function ItemRequestsPage() {
  return (
    <>
      <PageHeader
        title="Item Requests"
        subtitle="One queue for manufacturing, dealer / distributor and independent customer demand"
        actions={<NewButton href="/stock/item-requests/new" label="New Request" area="stock" />}
      />
      <ItemRequestsView />
    </>
  );
}
