import { PageHeader } from "@/components/page-header";
import { DealerDashboard } from "@/features/dashboards/dealer-dashboard";
import { dealerAnalytics } from "@/lib/services/dealers";
import { jobCardAnalytics } from "@/lib/services/job-cards";
import { warrantyAnalytics } from "@/lib/services/warranties";
import { recallAnalytics } from "@/lib/services/recalls";

export const metadata = { title: "Dealer & Aftersales · Seeka Motor" };
export const dynamic = "force-dynamic";

export default async function DealerDashboardPage() {
  const [a, jobs, warranty, recall] = await Promise.all([
    dealerAnalytics(),
    jobCardAnalytics(),
    warrantyAnalytics(),
    recallAnalytics(),
  ]);
  return (
    <>
      <PageHeader
        title="Dealer & Aftersales"
        subtitle="Dealer network, where your sales are, and top performers"
      />
      <DealerDashboard
        d={{
          total: a.total,
          active: a.active,
          vehiclesAssigned: a.vehiclesAssigned,
          delivered: a.delivered,
          deliveredValue: a.deliveredValue,
          pipeline: a.pipeline,
          openDemand: a.openDemand,
          byRegion: a.byRegion,
          leaderboard: a.leaderboard.map((r) => ({
            id: r.id,
            name: r.name,
            city: r.city,
            delivered: r.delivered,
            deliveredValue: r.deliveredValue,
          })),
          deliveries: a.deliveriesByMonth,
          aftersales: {
            openJobs: jobs.open,
            qcPending: jobs.qcPending,
            activeWarranties: warranty.activeCovers,
            expiringWarranties: warranty.expiringSoon,
            openRecalls: recall.openCampaigns,
            affectedVehicles: recall.affectedVehicles,
          },
        }}
      />
    </>
  );
}
