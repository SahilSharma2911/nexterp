import { redirect } from "next/navigation";
import Link from "next/link";
import { Undo2 } from "lucide-react";
import { getSession } from "@/lib/auth";
import { getDealerStock } from "@/lib/services/dealer-stock";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
import { PortalStockTabs } from "@/modules/portal/portal-stock-tabs";

export const metadata = { title: "My Stock · Seeka Motor" };
export const dynamic = "force-dynamic";

export default async function PortalStockPage() {
  const session = await getSession();
  if (!session?.dealerId) redirect("/portal");

  const lines = await getDealerStock(session.dealerId);
  const totalQty = lines.reduce((s, l) => s + l.qty, 0);
  const vehicles = lines.filter((l) => l.isVehicle).length;
  const stats: StatItem[] = [
    { label: "Stock lines", value: lines.length, color: "blue" },
    { label: "Units on hand", value: totalQty },
    { label: "Vehicles vs parts", value: `${vehicles} / ${lines.length - vehicles}` },
  ];

  return (
    <>
      <PageHeader
        title="My Stock"
        subtitle="What you currently hold in your dealership warehouse"
        actions={
          lines.length > 0 && (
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
        <PortalStockTabs lines={lines} />
      </div>
    </>
  );
}
