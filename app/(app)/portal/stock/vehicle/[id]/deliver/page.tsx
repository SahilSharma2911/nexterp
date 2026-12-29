import { redirect, notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getSession } from "@/lib/auth";
import { getDealerVehicleDetail } from "@/lib/services/dealer-stock";
import { portalDeliverOptions } from "@/lib/services/portal-vehicle";
import { PageHeader } from "@/components/page-header";
import { PortalDeliverForm } from "@/modules/portal/portal-deliver-form";

export const metadata = { title: "Deliver · Seeka Motor" };
export const dynamic = "force-dynamic";

export default async function PortalDeliverPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getSession();
  if (!session?.dealerId) redirect("/portal");

  const { id } = await params;
  const back = `/portal/stock/vehicle/${id}`;
  const v = await getDealerVehicleDetail(session.dealerId, id);
  if (!v) notFound();
  // Only the holder delivers, and only once the PDI has passed.
  if (!v.isHolder || v.status !== "PDI_DONE") redirect(back);

  const options = await portalDeliverOptions();

  return (
    <>
      <div className="mb-1">
        <Link
          href={back}
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" /> {v.model}
          {v.variant ? ` · ${v.variant}` : ""}
        </Link>
      </div>
      <PageHeader
        title="Deliver to customer"
        subtitle={`${v.vin} · record the buyer, warranty and any accessories, then hand over`}
      />
      <PortalDeliverForm
        vehicleId={id}
        options={options}
        defaultPlanId={v.warrantyPlanId}
        backHref={back}
      />
    </>
  );
}
