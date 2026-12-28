import { redirect, notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getSession } from "@/lib/auth";
import {
  getDistributorInfo,
  getChildDealerDetail,
  distributorOwnStock,
} from "@/lib/services/distributor-allocation";
import { PageHeader } from "@/components/page-header";
import { DistributorAllocateForm } from "@/modules/portal/distributor-allocate-form";

export const metadata = { title: "Allocate stock · Seeka Motor" };
export const dynamic = "force-dynamic";

export default async function DistributorAllocatePage({
  params,
}: {
  params: Promise<{ dealerId: string }>;
}) {
  const session = await getSession();
  if (!session?.dealerId) redirect("/portal");

  const info = await getDistributorInfo(session.dealerId);
  if (!info?.isDistributor) redirect("/portal/network");

  const { dealerId } = await params;
  const [dealer, ownStock] = await Promise.all([
    getChildDealerDetail(info.id, dealerId),
    distributorOwnStock(info.id),
  ]);
  if (!dealer) notFound();

  return (
    <>
      <div className="mb-1">
        <Link
          href={`/portal/network/${dealerId}`}
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" /> {dealer.name}
        </Link>
      </div>
      <PageHeader
        title={`Allocate stock to ${dealer.name}`}
        subtitle="Send items from your distribution store into this dealer's warehouse"
      />
      <DistributorAllocateForm
        dealerId={dealer.id}
        dealerName={dealer.name}
        ownStock={ownStock}
      />
    </>
  );
}
