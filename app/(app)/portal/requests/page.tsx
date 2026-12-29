import { redirect } from "next/navigation";
import Link from "next/link";
import { Plus } from "lucide-react";
import { getSession } from "@/lib/auth";
import { listItemRequests } from "@/lib/services/item-requests";
import {
  listDealerReturns,
  listDistributorDealerReturns,
} from "@/lib/services/dealer-returns";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { PortalRequestsTabs } from "@/modules/portal/portal-requests-tabs";
import { ALLOCATION_PURPOSE_LABELS } from "@/features/allocation-trade/schema";
import {
  getDistributorInfo,
  distributorOutgoingAllocations,
} from "@/lib/services/distributor-allocation";

export const metadata = { title: "My Requests · Seeka Motor" };
export const dynamic = "force-dynamic";

// Stock pushed to the dealer (staff / distributor allocations) vs stock the
// dealer asked for themselves.
const ALLOCATION_PURPOSES = ALLOCATION_PURPOSE_LABELS;

export default async function PortalRequestsPage() {
  const session = await getSession();
  if (!session?.dealerId) redirect("/portal");

  const rows = await listItemRequests({ channel: "DEALER", dealerId: session.dealerId });
  const allocations = rows.filter(
    (r) => r.purpose && ALLOCATION_PURPOSES.includes(r.purpose),
  );
  const requests = rows.filter((r) => !allocations.includes(r));
  // Split allocations by source: distributor allocations are named "DA-…", all
  // other allocations come straight from Seeka. Keeps the two sources distinct.
  const fromDistributor = allocations.filter((r) => r.name.startsWith("DA-"));
  const fromSeeka = allocations.filter((r) => !r.name.startsWith("DA-"));

  // If the viewer is a distributor, also surface the allocations they've made
  // out to their own dealers — so they can allocate & track from here too.
  const info = await getDistributorInfo(session.dealerId);
  const toDealers = info?.isDistributor
    ? await distributorOutgoingAllocations(info.id)
    : [];
  // Returns the distributor's dealers sent up to them to review / escalate.
  const dealerReturns = info?.isDistributor
    ? await listDistributorDealerReturns(info.id)
    : [];

  // The dealer's own returns & replacements (status Pending/Accepted/Rejected).
  const returns = (await listDealerReturns(session.dealerId)).map((r) => ({
    id: r.id,
    name: r.name,
    status: r.status,
    reason: r.reason ?? "—",
    writeOff: r.writeOff,
    units: r.units,
    reviewer: r.reviewer,
    replacementStage: r.replacementStage,
    at: r.postingAt,
  }));

  return (
    <>
      <PageHeader
        title="Requests & Allocations"
        subtitle="Stock you've asked for, and stock allocated to you — and where each one stands"
        actions={
          <Button asChild>
            <Link href="/portal/requests/new">
              <Plus className="size-4" /> Raise a request
            </Link>
          </Button>
        }
      />
      <PortalRequestsTabs
        requests={requests}
        fromSeeka={fromSeeka}
        fromDistributor={fromDistributor}
        toDealers={toDealers}
        returns={returns}
        dealerReturns={dealerReturns}
        isDistributor={!!info?.isDistributor}
      />
    </>
  );
}
