import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { getDealerStock } from "@/lib/services/dealer-stock";
import { PageHeader } from "@/components/page-header";
import { StatCards, type StatItem } from "@/components/analytics/stat-cards";
import { PortalStockTabs } from "@/modules/portal/portal-stock-tabs";
import { fmtMoney } from "@/lib/format";

export const metadata = { title: "My Stock · Seeka Motor" };
export const dynamic = "force-dynamic";

export default async function PortalStockPage() {
  const session = await getSession();
  if (!session?.dealerId) redirect("/portal");

  const lines = await getDealerStock(session.dealerId);
  const totalQty = lines.reduce((s, l) => s + l.qty, 0);
  const totalValue = lines.reduce((s, l) => s + l.stockValue, 0);
  const stats: StatItem[] = [
    { label: "Stock lines", value: lines.length, color: "blue" },
    { label: "Units on hand", value: totalQty },
    { label: "Stock value", value: fmtMoney(totalValue), color: "green" },
  ];

  return (
    <>
      <PageHeader title="My Stock" subtitle="What you currently hold in your dealership warehouse" />
      <div className="space-y-4">
        <StatCards items={stats} count={3} />
        <PortalStockTabs lines={lines} />
      </div>
    </>
  );
}
