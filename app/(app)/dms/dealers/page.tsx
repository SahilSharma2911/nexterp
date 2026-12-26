import { PageHeader } from "@/components/page-header";
import { DealersView } from "@/modules/dms/dealers/dealers-view";
import { DealerAnalytics } from "@/modules/dms/dealers/dealer-analytics";

export const metadata = { title: "Dealers · Seeka Motor" };

export const dynamic = "force-dynamic";

export default function DealersPage() {
  return (
    <>
      <PageHeader
        title="Dealers & distributors"
        subtitle="Dealership network — distributors and the dealers under them, plus independent dealers. Onboard new ones from Settings › Users."
      />
      <div className="space-y-6">
        <DealerAnalytics compact />
        <DealersView />
      </div>
    </>
  );
}
