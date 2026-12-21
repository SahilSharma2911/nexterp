import { Suspense } from "react";
import { PageHeader } from "@/components/page-header";
import { ComplaintForm } from "@/modules/crm/complaints/complaint-form";
export const metadata = { title: "New Complaint · Seeka CRM" };
export const dynamic = "force-dynamic";
export default function NewComplaintPage() {
  return (
    <>
      <PageHeader title="New Complaint" subtitle="Register a customer issue — it gets an SLA from its priority" />
      <Suspense><ComplaintForm /></Suspense>
    </>
  );
}
