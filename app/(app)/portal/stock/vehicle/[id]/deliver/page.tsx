import { redirect, notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, SquarePen, TriangleAlert } from "lucide-react";
import { getSession } from "@/lib/auth";
import { getDealerVehicleDetail } from "@/lib/services/dealer-stock";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
        subtitle={`${v.vin} · record the buyer and hand over`}
      />
      {v.detailsComplete ? (
        <PortalDeliverForm vehicleId={id} backHref={back} />
      ) : (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
            <TriangleAlert className="size-8 text-amber-500" />
            <div>
              <p className="font-medium">Complete the vehicle details first</p>
              <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
                This unit can&apos;t be delivered until its identity is filled in — serials,
                battery health, chassis number and colour.
              </p>
            </div>
            <Button asChild>
              <Link href={`${back}/identity`}>
                <SquarePen className="size-4" /> Complete details
              </Link>
            </Button>
          </CardContent>
        </Card>
      )}
    </>
  );
}
