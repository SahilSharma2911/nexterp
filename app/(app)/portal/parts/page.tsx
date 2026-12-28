import { redirect } from "next/navigation";
import { Wrench, Package } from "lucide-react";
import { getSession } from "@/lib/auth";
import { listItems } from "@/lib/services/items";
import { SPARE_PART_GROUP, ACCESSORY_GROUP } from "@/features/items/item-groups";
import { PageHeader } from "@/components/page-header";
import { Section } from "@/modules/portal/catalogue";

export const metadata = { title: "Spare Parts & Accessories · Seeka Motor" };
export const dynamic = "force-dynamic";

const LIST = { page: 1, limit: 500, search: "", sort: "" };

export default async function PortalPartsPage() {
  const session = await getSession();
  if (!session?.dealerId) redirect("/portal");

  const [parts, accessories] = await Promise.all([
    listItems(LIST, { group: SPARE_PART_GROUP }),
    listItems(LIST, { group: ACCESSORY_GROUP }),
  ]);

  return (
    <>
      <PageHeader
        title="Spare Parts & Accessories"
        subtitle="Replaceable service parts and add-ons — tap any item for details and to request it"
      />
      <div className="space-y-6">
        <Section
          title="Spare Parts"
          subtitle="Replaceable parts for service"
          rows={parts.rows}
          Icon={Wrench}
        />
        <Section
          title="Accessories"
          subtitle="Add-ons and extras"
          rows={accessories.rows}
          Icon={Package}
        />
      </div>
    </>
  );
}
