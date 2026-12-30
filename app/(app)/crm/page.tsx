import { PageHeader } from "@/components/page-header";
import { CrmOverview } from "@/modules/crm/overview";
import { MyTargetCard } from "@/modules/crm/salespeople/my-target-card";
export const metadata = { title: "CRM · Seeka" };
export const dynamic = "force-dynamic";
export default function CrmHomePage() {
  return (<><PageHeader title="CRM" subtitle="Everything happening in the CRM — what needs action, the customer journey and bookings to delivery" /><MyTargetCard /><CrmOverview /></>);
}
