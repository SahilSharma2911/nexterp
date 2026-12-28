import { PageHeader } from "@/components/page-header";
import { WarrantyRegisterForm } from "@/modules/dms/warranty-registrations/register-form";

export const metadata = { title: "Register Warranty · Seeka Motor" };
export const dynamic = "force-dynamic";

export default async function RegisterWarrantyPage(props: {
  searchParams: Promise<{ vehicle?: string }>;
}) {
  const { vehicle } = await props.searchParams;
  return (
    <>
      <PageHeader
        title="Register Warranty"
        subtitle="Apply a plan to a delivered vehicle — generates coverages & a certificate"
      />
      <WarrantyRegisterForm prefillVehicleId={vehicle} />
    </>
  );
}
