import { Suspense } from "react";
import { PageHeader } from "@/components/page-header";
import { ManagerTargetForm } from "@/modules/crm/salespeople/manager-target-form";

export const metadata = { title: "Sales Manager Target · Seeka CRM" };
export const dynamic = "force-dynamic";

export default async function SalesManagerTargetPage(props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  return (
    <>
      <PageHeader title="Sales manager target" subtitle="The month's goal for this manager — achieved counts everything their dealers do" />
      <Suspense><ManagerTargetForm id={id} /></Suspense>
    </>
  );
}
