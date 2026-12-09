import { PageHeader } from "@/components/page-header";
import { LeadCaptureForm } from "@/modules/crm/leads/capture-form";

export const metadata = { title: "Capture Lead · Seeka CRM" };

export default function CaptureLeadPage() {
  return (
    <>
      <PageHeader title="Capture Lead" subtitle="New inquiry — auto-routes to the PIN's dealer" />
      <LeadCaptureForm />
    </>
  );
}
