import { PageHeader } from "@/components/page-header";
import { NotificationsView } from "@/modules/crm/notifications/notifications-view";
export const metadata = { title: "Notifications · Seeka CRM" };
export const dynamic = "force-dynamic";
export default function CrmNotificationsPage() {
  return (<><PageHeader title="Notifications" subtitle="CRM events — lead routing, bookings & reminders" /><NotificationsView /></>);
}
