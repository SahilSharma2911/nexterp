import { PageHeader } from "@/components/page-header";
import { TestDrivesView } from "@/modules/crm/engagement/test-drives-view";
export const metadata = { title: "Test Drives · Seeka CRM" };
export const dynamic = "force-dynamic";
export default function TestDrivesPage() {
  return (<><PageHeader title="Test Drives" subtitle="Scheduled, completed & conversion" /><TestDrivesView /></>);
}
