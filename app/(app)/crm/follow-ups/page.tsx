import { PageHeader } from "@/components/page-header";
import { FollowUpsQueue } from "@/modules/crm/engagement/follow-ups-queue";
export const metadata = { title: "Follow-ups · Seeka CRM" };
export const dynamic = "force-dynamic";
export default function FollowUpsPage() {
  return (<><PageHeader title="Follow-ups" subtitle="No qualified lead should be forgotten" /><FollowUpsQueue /></>);
}
