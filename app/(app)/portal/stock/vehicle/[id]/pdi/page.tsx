import { redirect, notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getSession } from "@/lib/auth";
import { getDealerVehicleDetail } from "@/lib/services/dealer-stock";
import { getActivePdiChecklist } from "@/lib/services/pdi-checklist";
import { portalGetPdiDraft } from "@/lib/services/portal-vehicle";
import { PageHeader } from "@/components/page-header";
import { PortalPdiForm } from "@/modules/portal/portal-pdi-form";

export const metadata = { title: "PDI · Seeka Motor" };
export const dynamic = "force-dynamic";

export default async function PortalPdiPage({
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
  // PDI is only run by the holder, and only once the unit is at the showroom.
  if (!v.isHolder || v.status !== "AT_DEALER") redirect(back);

  const [checklist, draft] = await Promise.all([
    getActivePdiChecklist(),
    portalGetPdiDraft(session.dealerId, id),
  ]);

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
        title="Pre-Delivery Inspection"
        subtitle={`${v.vin} · work through each area, flag issues as punch items, add photos`}
      />
      <PortalPdiForm vehicleId={id} checklist={checklist} draft={draft} backHref={back} />
    </>
  );
}
