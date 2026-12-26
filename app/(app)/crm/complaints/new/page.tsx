import { Suspense } from "react";
import { PageHeader } from "@/components/page-header";
import { ComplaintForm } from "@/modules/crm/complaints/complaint-form";
export const metadata = { title: "Raise a Ticket · Seeka CRM" };
export const dynamic = "force-dynamic";
export default function NewComplaintPage() {
  return (
    <>
      <PageHeader title="Raise a support ticket" subtitle="Who it is for, when in their journey it came up, and what the issue is" />
      <Suspense><ComplaintForm /></Suspense>
    </>
  );
}
