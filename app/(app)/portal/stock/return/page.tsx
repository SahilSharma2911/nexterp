import { redirect } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getSession } from "@/lib/auth";
import { getDealerStock } from "@/lib/services/dealer-stock";
import { getDistributorInfo } from "@/lib/services/distributor-allocation";
import { PageHeader } from "@/components/page-header";
import { PortalReturnForm } from "@/modules/portal/portal-return-form";

export const metadata = { title: "Return stock · Seeka Motor" };
export const dynamic = "force-dynamic";

export default async function PortalReturnPage({
  searchParams,
}: {
  searchParams: Promise<{ item?: string }>;
}) {
  const session = await getSession();
  if (!session?.dealerId) redirect("/portal");

  const { item: preselectId } = await searchParams;
  // Only what's actually available to send back (physical minus reserved / held).
  const stock = (await getDealerStock(session.dealerId))
    .filter((l) => l.availableQty > 0)
    .map((l) => ({
      itemId: l.itemId,
      itemName: l.itemName,
      uom: l.uom,
      qty: l.availableQty,
    }));

  // A child dealer may send its return to its distributor or straight to Seeka.
  const info = await getDistributorInfo(session.dealerId);
  const distributorName = info?.parent?.name ?? null;

  return (
    <>
      <div className="mb-1">
        <Link
          href="/portal/stock"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" /> My Stock
        </Link>
      </div>
      <PageHeader
        title="Return / replacement"
        subtitle={
          distributorName
            ? `Send stock back — your distributor or Seeka reviews it and either scraps it or sends a replacement`
            : "Send stock back to Seeka — they review and either scrap it or send a replacement"
        }
      />
      <PortalReturnForm
        stock={stock}
        preselectId={preselectId}
        distributorName={distributorName}
      />
    </>
  );
}
