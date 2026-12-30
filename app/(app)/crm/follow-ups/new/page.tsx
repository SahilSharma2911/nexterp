import { PageHeader } from "@/components/page-header";
import { NewFollowUpForm } from "@/modules/crm/engagement/new-follow-up";
export const metadata = { title: "New Follow-up · Seeka CRM" };
export const dynamic = "force-dynamic";
export default function NewFollowUpPage() {
  return (<><PageHeader title="New follow-up" subtitle="Pick the lead, when to follow up, and how" /><NewFollowUpForm /></>);
}
