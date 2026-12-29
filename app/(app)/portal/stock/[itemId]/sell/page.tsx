import { redirect, notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getSession } from "@/lib/auth";
import { getDealerStockItemDetail } from "@/lib/services/dealer-stock";
import { PageHeader } from "@/components/page-header";
import { PortalSellForm } from "@/modules/portal/portal-sell-form";

export const metadata = { title: "Sell · Seeka Motor" };
export const dynamic = "force-dynamic";

export default async function PortalSellPartPage({
  params,
}: {
  params: Promise<{ itemId: string }>;
}) {
  const session = await getSession();
  if (!session?.dealerId) redirect("/portal");

  const { itemId } = await params;
  const back = `/portal/stock/${itemId}`;
  const d = await getDealerStockItemDetail(session.dealerId, itemId);
  if (!d) notFound();

  // Vehicles are sold through the delivery flow; this is parts / accessories only.
  if (d.item.operationalType === "FINISHED_GOOD" || d.qty <= 0) redirect(back);

  return (
    <>
      <div className="mb-1">
        <Link
          href={back}
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" /> {d.item.itemName}
        </Link>
      </div>
      <PageHeader
        title="Sell to customer"
        subtitle={`${d.item.itemCode} · record the buyer and issue from stock`}
      />
      <PortalSellForm
        itemId={itemId}
        itemName={d.item.itemName}
        uom={d.item.stockUom}
        available={d.qty}
        defaultPrice={Number(d.item.salesRate ?? 0)}
        backHref={back}
      />
    </>
  );
}
