import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { listItems } from "@/lib/services/items";
import { getDealerItemPositions } from "@/lib/services/dealer-stock";
import { SPARE_PART_GROUP, ACCESSORY_GROUP } from "@/features/items/item-groups";
import { PageHeader } from "@/components/page-header";
import { PortalRequestForm, type PortalCatalog } from "@/modules/portal/portal-request-form";
import type { ItemListItem } from "@/features/items/schema";

export const metadata = { title: "Raise a request · Seeka Motor" };
export const dynamic = "force-dynamic";

const LIST = { page: 1, limit: 500, search: "", sort: "" };

// A dealer orders from three distinct catalogues — complete vehicles, spare
// parts and accessories — so give each its own tab instead of one flat picker.
function toOpt(r: ItemListItem) {
  return {
    id: r.id,
    code: r.itemCode,
    name: r.itemName,
    uom: r.stockUom,
    onHand: r.onHand,
    rate: r.valuationRate,
    imageUrl: r.imageUrl,
  };
}

export default async function PortalNewRequestPage({
  searchParams,
}: {
  searchParams: Promise<{ item?: string }>;
}) {
  const session = await getSession();
  if (!session?.dealerId) redirect("/portal");

  const { item: preselectId } = await searchParams;
  const [products, spares, accessories, positions] = await Promise.all([
    listItems(LIST, { operationalType: "FINISHED_GOOD" }),
    listItems(LIST, { group: SPARE_PART_GROUP }),
    listItems(LIST, { group: ACCESSORY_GROUP }),
    getDealerItemPositions(session.dealerId),
  ]);

  const catalog: PortalCatalog = {
    product: products.rows.map(toOpt),
    spare: spares.rows.map(toOpt),
    accessory: accessories.rows.map(toOpt),
  };

  return (
    <>
      <PageHeader
        title="Raise a request"
        subtitle="Ask Seeka Motors to allocate stock to your dealership"
      />
      <PortalRequestForm catalog={catalog} positions={positions} preselectId={preselectId} />
    </>
  );
}
