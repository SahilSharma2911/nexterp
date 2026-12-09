import Link from "next/link";
import { BarChart3, ClipboardList, Factory, ScanLine, ShieldCheck, ShieldQuestion } from "lucide-react";
import { NewButton } from "@/components/new-button";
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
        subtitle="Coverage registered at sale · claims & eligibility"
        actions={
          <div className="flex items-center gap-2">
            <Button asChild variant="outline">
              <Link href="/dms/warranties/registrations">
                <ShieldCheck className="size-4" />
                Registrations
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/dms/warranties/plans">
                <ClipboardList className="size-4" />
                Plans
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/dms/warranties/fault-codes">
                <ScanLine className="size-4" />
                Fault Codes
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/dms/warranties/eligibility">
                <ShieldQuestion className="size-4" />
                Eligibility
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/dms/warranties/oem-mapping">
                <Factory className="size-4" />
                OEM Mapping
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/dms/warranties/analytics">
                <BarChart3 className="size-4" />
                Analytics
              </Link>
            </Button>
            <NewButton
              href="/dms/warranties/new"
              label="New Warranty"
              area="dms"
            />
          </div>
        }
      />
      <div className="space-y-6">
        <WarrantyAnalytics />
        <WarrantiesTable />
      </div>
    </>
  );
}
