import { PageHeader } from "@/components/page-header";
import { VehicleDashboard } from "@/features/dashboards/vehicle-dashboard";
import { vehicleAnalytics } from "@/lib/services/vehicles";
import { dealerAnalytics } from "@/lib/services/dealers";

export const metadata = { title: "Vehicle Lifecycle · Seeka Motor" };
export const dynamic = "force-dynamic";

export default async function VehicleDashboardPage() {
  const [v, dealer] = await Promise.all([vehicleAnalytics(), dealerAnalytics()]);

  // Vehicles in the field, grouped by their dealer's state (for the map).
  const byState = new Map<string, number>();
  for (const loc of dealer.locations) {
    if (loc.state) byState.set(loc.state, (byState.get(loc.state) ?? 0) + loc.vehicles);
  }
  const vehiclesByState = [...byState].map(([name, value]) => ({ name, value }));

  return (
    <>
      <PageHeader
        title="Vehicle Lifecycle"
        subtitle="From stock to delivery to service — and where the fleet is"
      />
      <VehicleDashboard
        d={{
          total: v.total,
          inStock: v.inStock,
          inPipeline: v.inPipeline,
          delivered: v.delivered,
          deliveredValue: v.deliveredValue,
          inventoryValue: v.inventoryValue,
          avgSoH: v.avgSoH,
          aging: {
            oldestDays: v.oldestDays,
            avgAgeDays: v.avgAgeDays,
            agingThreshold: v.agingThreshold,
            agingCount: v.agingCount,
            queue: v.fifoQueue.map((q) => ({
              id: q.id,
              vin: q.vin,
              model: q.model,
              daysInStock: q.daysInStock,
            })),
          },
          byStage: v.byStage,
          deliveries: v.deliveriesByMonth,
          vehiclesByState,
          recent: v.recentActivity.slice(0, 8).map((e) => ({
            id: e.id,
            vin: e.vin,
            model: e.model,
            stage: e.stage,
            at: e.at,
          })),
        }}
      />
    </>
  );
}
