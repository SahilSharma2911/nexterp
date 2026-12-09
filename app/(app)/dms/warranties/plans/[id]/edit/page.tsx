import { PageHeader } from "@/components/page-header";
import { WarrantyPlanForm } from "@/modules/dms/warranty-plans/plan-form";

export const metadata = { title: "Edit Warranty Plan · Seeka Motor" };

export default async function EditWarrantyPlanPage(props: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await props.params;
  return (
    <>
      <PageHeader title="Edit Warranty Plan" subtitle="Update coverage terms" />
      <WarrantyPlanForm planId={id} />
    </>
  );
}
