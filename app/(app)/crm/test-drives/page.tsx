import { PageHeader } from "@/components/page-header";
import { TestDrivesView } from "@/modules/crm/engagement/test-drives-view";
import { TestDriveDashboardView } from "@/modules/crm/dashboards/test-drive-dashboard";
export const metadata = { title: "Test Drives · Seeka CRM" };
export const dynamic = "force-dynamic";
export default function TestDrivesPage() {
  return (
    <>
      <PageHeader title="Test Drive & Follow-Up" subtitle="Scheduled drives, follow-up reminders and conversion from test drive to booking" />
      <div className="space-y-6">
        <TestDriveDashboardView />
        <TestDrivesView />
      </div>
    </>
  );
}
