import { redirect } from "next/navigation";
import { Car } from "lucide-react";
import { getSession } from "@/lib/auth";
import { listItems } from "@/lib/services/items";
import { PageHeader } from "@/components/page-header";
import { Section } from "@/modules/portal/catalogue";

export const metadata = { title: "Vehicles · Seeka Motor" };
export const dynamic = "force-dynamic";

const LIST = { page: 1, limit: 500, search: "", sort: "" };

export default async function PortalProductsPage() {
  const session = await getSession();
  if (!session?.dealerId) redirect("/portal");

  const products = await listItems(LIST, { operationalType: "FINISHED_GOOD" });

  return (
    <>
      <PageHeader
        title="Vehicles"
        subtitle="Complete, ready-to-sell EVs — tap any model for details and to request it"
      />
      <div className="space-y-6">
        <Section
          title="Finished Products"
          subtitle="Complete, ready-to-sell EVs"
          rows={products.rows}
          Icon={Car}
        />
      </div>
    </>
  );
}
