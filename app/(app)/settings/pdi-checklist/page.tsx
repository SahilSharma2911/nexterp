import { PageHeader } from "@/components/page-header";
import { PdiChecklistManager } from "@/features/pdi-checklist/pdi-checklist-manager";

export const metadata = { title: "PDI Checklist · Seeka Motor" };
export const dynamic = "force-dynamic";

export default function PdiChecklistSettingsPage() {
  return (
    <>
      <PageHeader
        title="PDI Checklist"
        subtitle="The standard pre-delivery inspection every vehicle is checked against"
      />
      <PdiChecklistManager />
    </>
  );
}
