import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { listItems } from "@/lib/services/items";
import { SPARE_PART_GROUP, ACCESSORY_GROUP } from "@/features/items/item-groups";
import { PageHeader } from "@/components/page-header";
import { PortalShop } from "@/modules/portal/portal-shop";

export const metadata = { title: "Shop · Seeka Motor" };
export const dynamic = "force-dynamic";

const LIST = { page: 1, limit: 500, search: "", sort: "" };

export default async function PortalShopPage() {
  const session = await getSession();
  if (!session?.dealerId) redirect("/portal");

  const [products, parts, accessories] = await Promise.all([
    listItems(LIST, { operationalType: "FINISHED_GOOD" }),
    listItems(LIST, { group: SPARE_PART_GROUP }),
    listItems(LIST, { group: ACCESSORY_GROUP }),
  ]);

  return (
    <>
      <PageHeader
        title="Shop"
        subtitle="Browse vehicles, spare parts and accessories — tap any item for details and to request it"
      />
      <PortalShop
        vehicles={products.rows}
        parts={parts.rows}
        accessories={accessories.rows}
      />
    </>
  );
}
