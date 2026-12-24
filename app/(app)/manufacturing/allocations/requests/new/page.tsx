import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { MaterialRequestForm } from "@/features/allocations/material-request-form";

export const metadata = { title: "New Material Request · Seeka Motor" };

export default function NewMaterialRequestPage() {
  return (
    <>
      <Link
        href="/manufacturing/allocations"
        className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> Allocations &amp; Requests
      </Link>
      <PageHeader
        title="Request materials"
        subtitle="Raise a procurement request for a production team — it goes to Purchasing to buy"
      />
      <MaterialRequestForm />
    </>
  );
}
