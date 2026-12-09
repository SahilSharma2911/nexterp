import Link from "next/link";
import { ShieldPlus } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { WarrantiesTable } from "@/modules/dms/warranties/warranties-table";
import { WarrantyAnalytics } from "@/modules/dms/warranties/warranty-analytics";

export const metadata = { title: "Warranties · Seeka Motor" };

export const dynamic = "force-dynamic";

export default function WarrantiesPage() {
  return (
    <>
      <PageHeader
        title="Warranties"
        subtitle="Coverage registered at sale · claims, eligibility & reconciliation"
        actions={
          <Button asChild>
            <Link href="/dms/warranties/register">
              <ShieldPlus className="size-4" />
              Register Warranty
            </Link>
          </Button>
        }
      />
      <div className="space-y-6">
        <WarrantyAnalytics />
        <WarrantiesTable />
      </div>
    </>
  );
}
