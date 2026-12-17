import { PageHeader } from "@/components/page-header";
import { CrmSettings } from "@/modules/crm/settings/crm-settings";

export const metadata = { title: "CRM Settings · Seeka CRM" };
export const dynamic = "force-dynamic";

export default function CrmSettingsPage() {
  return (
    <>
      <PageHeader title="CRM Settings" subtitle="Authorised vehicle prices and the lead-capture API" />
      <CrmSettings />
    </>
  );
}
