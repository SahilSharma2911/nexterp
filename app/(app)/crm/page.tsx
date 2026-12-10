import { PageHeader } from "@/components/page-header";
import { CrmOverview } from "@/modules/crm/overview";
export const metadata = { title: "CRM · Seeka" };
export const dynamic = "force-dynamic";
export default function CrmHomePage() {
  return (<><PageHeader title="CRM" subtitle="Customer acquisition & dealer network — at a glance" /><CrmOverview /></>);
}
