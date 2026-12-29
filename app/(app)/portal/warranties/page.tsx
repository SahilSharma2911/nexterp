import { redirect } from "next/navigation";
import Link from "next/link";
import { ShieldCheck, ShieldQuestion } from "lucide-react";
import { getSession } from "@/lib/auth";
import { getDealerWarranties } from "@/lib/services/portal-warranties";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PortalWarrantiesTable } from "@/modules/portal/portal-warranties-table";

export const metadata = { title: "Warranties · Seeka Motor" };
export const dynamic = "force-dynamic";

export default async function PortalWarrantiesPage() {
  const session = await getSession();
  if (!session?.dealerId) redirect("/portal");

  const rows = await getDealerWarranties(session.dealerId);

  return (
    <>
      <PageHeader
        title="Warranties"
        subtitle="Warranty certificates issued on the vehicles you've delivered"
        actions={
          <Button asChild variant="outline">
            <Link href="/portal/warranties/eligibility">
              <ShieldQuestion className="size-4" /> Check eligibility
            </Link>
          </Button>
        }
      />

      {rows.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-12 text-center text-sm text-muted-foreground">
            <ShieldCheck className="size-8 text-muted-foreground/40" />
            No warranties yet. A certificate is issued automatically when you deliver a vehicle.
          </CardContent>
        </Card>
      ) : (
        <PortalWarrantiesTable data={rows} />
      )}
    </>
  );
}
