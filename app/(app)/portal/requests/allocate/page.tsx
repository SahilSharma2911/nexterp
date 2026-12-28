import { redirect } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getSession } from "@/lib/auth";
import {
  getDistributorInfo,
  distributorChildDealers,
  distributorOwnStock,
} from "@/lib/services/distributor-allocation";
import { PageHeader } from "@/components/page-header";
import { DistributorAllocatePicker } from "@/modules/portal/distributor-allocate-picker";

export const metadata = { title: "Allocate to a dealer · Seeka Motor" };
export const dynamic = "force-dynamic";

export default async function PortalAllocatePage() {
  const session = await getSession();
  if (!session?.dealerId) redirect("/portal");

  const info = await getDistributorInfo(session.dealerId);
  if (!info?.isDistributor) redirect("/portal/requests");

  const [dealers, ownStock] = await Promise.all([
    distributorChildDealers(info.id),
    distributorOwnStock(info.id),
  ]);

  return (
    <>
      <div className="mb-1">
        <Link
          href="/portal/requests?tab=todealers"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" /> Requests &amp; Allocations
        </Link>
      </div>
      <PageHeader
        title="Allocate to a dealer"
        subtitle="Send items from your distribution store to one of your dealers"
      />
      <DistributorAllocatePicker
        dealers={dealers.map((d) => ({ id: d.id, name: d.name, warehouseId: d.warehouseId }))}
        ownStock={ownStock}
      />
    </>
  );
}
