import { PageHeader } from "@/components/page-header";
import { WarrantyPlanForm } from "@/modules/dms/warranty-plans/plan-form";

export const metadata = { title: "New Warranty Plan · Seeka Motor" };

export default function NewWarrantyPlanPage() {
  return (
    <>
      <PageHeader title="New Warranty Plan" subtitle="Define reusable coverage terms" />
      <WarrantyPlanForm />
    </>
  );
}
