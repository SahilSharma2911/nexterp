import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { itemOptions } from "@/lib/services/items";
import { PageHeader } from "@/components/page-header";
import { PortalRequestForm } from "@/modules/portal/portal-request-form";

export const metadata = { title: "Raise a request · Seeka Motor" };
export const dynamic = "force-dynamic";

export default async function PortalNewRequestPage({
  searchParams,
}: {
  searchParams: Promise<{ item?: string }>;
}) {
  const session = await getSession();
  if (!session?.dealerId) redirect("/portal");

  const { item: preselectId } = await searchParams;
  const opts = await itemOptions();
  const items = opts.map((o) => ({
    id: o.id,
    label: `${o.itemName} (${o.itemCode})`,
    uom: o.stockUom,
  }));

  return (
    <>
      <PageHeader title="Raise a request" subtitle="Ask Seeka Motors to allocate stock to your dealership" />
      <PortalRequestForm items={items} preselectId={preselectId} />
    </>
  );
}
