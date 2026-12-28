import { redirect } from "next/navigation";
import { Building2 } from "lucide-react";
import { getSession } from "@/lib/auth";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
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

  // A sub-dealer under a distributor → show who supplies them (their
  // distributor), not sibling dealers.
  if (!info.isDistributor && info.parent) {
    const p = info.parent;
    const contact = [p.contactPerson, p.phone, p.email].filter(Boolean).join(" · ");
    return (
      <>
        <PageHeader
          title="My Distributor"
          subtitle="The distributor who supplies your dealership"
        />
        <Card className="max-w-xl">
          <CardContent className="space-y-3 p-5">
            <div className="flex items-start gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Building2 className="size-5" />
              </span>
              <div>
                <div className="text-base font-semibold">{p.name}</div>
                {p.city && (
                  <div className="text-sm text-muted-foreground">{p.city}</div>
                )}
              </div>
            </div>
            {contact && (
              <p className="text-sm text-muted-foreground">{contact}</p>
            )}
            <p className="rounded-md border border-dashed px-3 py-2 text-xs text-muted-foreground">
              Stock and vehicles are supplied to you by {p.name}. Raise a request
              on <strong>My Requests</strong> and they&apos;ll fulfil it.
            </p>
          </CardContent>
        </Card>
      </>
    );
  }

  // Independent dealer (no distributor) → supplied directly by Seeka.
  if (!info.isDistributor) {
    return (
      <>
        <PageHeader
          title="My Network"
          subtitle="How your dealership is supplied"
        />
        <Card className="max-w-xl">
          <CardContent className="flex items-start gap-3 p-5">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Building2 className="size-5" />
            </span>
            <div>
              <div className="text-base font-semibold">Seeka Motors</div>
              <p className="mt-0.5 text-sm text-muted-foreground">
                You&apos;re an independent dealer — supplied directly by Seeka
                Motors, with no distributor in between. Raise a request on{" "}
                <strong>My Requests</strong> to get stock allocated.
              </p>
            </div>
          </CardContent>
        </Card>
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
