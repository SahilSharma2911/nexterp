import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { PageHeader } from "@/components/page-header";
import {
  getDistributorInfo,
  distributorChildDealers,
  distributorOwnStock,
  distributorDealerRequests,
  distributorVehicles,
} from "@/lib/services/distributor-allocation";
import { DistributorNetwork } from "@/modules/portal/distributor-network";

export const metadata = { title: "My Dealers · Seeka Motor" };
export const dynamic = "force-dynamic";

export default async function PortalNetworkPage() {
  const session = await getSession();
  if (!session?.dealerId) redirect("/portal");

  const info = await getDistributorInfo(session.dealerId);
  if (!info) redirect("/portal");

  if (!info.isDistributor) {
    return (
      <>
        <PageHeader
          title="My Dealers"
          subtitle="Allocate stock to the dealers in your network"
        />
        <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
          This view is for <strong>distributors</strong> who manage sub-dealers.
          Your account isn&apos;t set up as a distributor.
        </div>
      </>
    );
  }

  const [dealers, ownStock, requests, vehicles] = await Promise.all([
    distributorChildDealers(info.id),
    distributorOwnStock(info.id),
    distributorDealerRequests(info.id),
    distributorVehicles(info.id),
  ]);

  return (
    <>
      <PageHeader
        title="My Dealers"
        subtitle="Your dealers and the stock you allocate to them from your distribution store"
      />
      <DistributorNetwork
        dealers={dealers}
        ownStock={ownStock}
        requests={requests}
        vehicles={vehicles}
      />
    </>
  );
}
