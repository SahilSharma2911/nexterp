import { PageHeader } from "@/components/page-header";
import { NotificationsView } from "@/features/notifications/notifications-view";

export const metadata = { title: "Notifications · Seeka Motor" };
export const dynamic = "force-dynamic";

export default function NotificationsPage() {
  return (
    <>
      <PageHeader
        title="Notifications"
        subtitle="Everything across the platform that needs your attention"
      />
      <NotificationsView />
    </>
  );
}
