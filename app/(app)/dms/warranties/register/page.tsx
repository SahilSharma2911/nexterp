import { PageHeader } from "@/components/page-header";
import { WarrantyRegisterForm } from "@/modules/dms/warranty-registrations/register-form";

export const metadata = { title: "Register Warranty · Seeka Motor" };

export default function RegisterWarrantyPage() {
  return (
    <>
      <PageHeader
        title="Register Warranty"
        subtitle="Apply a plan to a delivered vehicle — generates coverages & a certificate"
      />
      <WarrantyRegisterForm />
    </>
  );
}
