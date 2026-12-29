import { redirect } from "next/navigation";
import Link from "next/link";
import { Undo2 } from "lucide-react";
import { getSession } from "@/lib/auth";
import {
  getDealerStock,
  getDealerVehicleUnits,
  getChildDealerVehicles,
} from "@/lib/services/dealer-stock";
import { getDistributorInfo } from "@/lib/services/distributor-allocation";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
import { PortalStockTabs } from "@/modules/portal/portal-stock-tabs";

export const metadata = { title: "My Stock · Seeka Motor" };
export const dynamic = "force-dynamic";

export default async function PortalStockPage() {
  const session = await getSession();
  if (!session?.dealerId) redirect("/portal");

  const [lines, vehicleUnits, info] = await Promise.all([
    getDealerStock(session.dealerId),
    getDealerVehicleUnits(session.dealerId),
    getDistributorInfo(session.dealerId),
  ]);
  // A distributor can also track the vehicles it sent on to its dealers.
  const atDealers = info?.isDistributor
    ? await getChildDealerVehicles(session.dealerId)
    : [];
  // Parts & accessories stay as aggregated qty; finished goods are unique units.
  const parts = lines.filter((l) => !l.isVehicle);
  const partUnits = parts.reduce((s, l) => s + l.qty, 0);
  const heldVehicles = vehicleUnits.filter((v) => v.held).length;

  const stats: StatItem[] = [
    { label: "Vehicles on hand", value: heldVehicles, color: "blue" },
    { label: "Incoming vehicles", value: vehicleUnits.length - heldVehicles },
    { label: "Part & accessory units", value: partUnits },
  ];

  return (
    <>
      <PageHeader
        title="My Stock"
        subtitle="What you currently hold in your dealership warehouse"
        actions={
          (parts.length > 0 || vehicleUnits.length > 0) && (
            <Button asChild variant="outline">
              <Link href="/portal/stock/return">
                <Undo2 className="size-4" /> Return / replace
              </Link>
            </Button>
          )
        }
      />
      <div className="space-y-4">
        <StatCards items={stats} count={3} />
        <PortalStockTabs vehicles={vehicleUnits} parts={parts} atDealers={atDealers} />
      </div>
    </>
  );
}
