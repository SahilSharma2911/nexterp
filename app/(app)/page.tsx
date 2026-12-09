import { DashboardView } from "@/features/dashboard/dashboard-view";

export const metadata = { title: "Overview · Seeka Motor" };

export const dynamic = "force-dynamic";

export default function DashboardPage() {
  return <DashboardView />;
}
