import { PageHeader } from "@/components/page-header";
import { NewButton } from "@/components/new-button";
import { ItemRequestsView } from "@/features/item-requests/item-requests-view";
import { DistributionNav } from "@/features/distribution/distribution-nav";

export const metadata = { title: "Distribution · Requests · Seeka Motor" };

export const dynamic = "force-dynamic";

export default function ItemRequestsPage() {
  return (
    <>
      <PageHeader
        title="Distribution"
        subtitle="Requests — every incoming ask (manufacturing, dealer / distributor, customer) in one queue"
        actions={<NewButton href="/stock/item-requests/new" label="New Request" area="stock" />}
      />
      <DistributionNav />
      <ItemRequestsView />
    </>
  );
}
