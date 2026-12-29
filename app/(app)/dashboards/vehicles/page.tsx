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

  // Bucket the 7 lifecycle stages into the 4 the field cares about, for the
  // status-distribution donut (In Warehouse / In Transit / At Showroom / Delivered).
  const BUCKET: Record<string, { label: string; color: string }> = {
    "At Warehouse": { label: "In Warehouse", color: "#10b981" },
    Allocated: { label: "In Warehouse", color: "#10b981" },
    "In Transit": { label: "In Transit", color: "#f59e0b" },
    "At Distributor": { label: "In Transit", color: "#f59e0b" },
    "At Dealer": { label: "At Showroom", color: "#8b5cf6" },
    "PDI Passed": { label: "At Showroom", color: "#8b5cf6" },
    Delivered: { label: "Delivered", color: "#2563eb" },
    "In Service": { label: "In Service", color: "#ec4899" },
  };
  const distMap = new Map<string, { value: number; color: string }>();
  for (const s of v.byStage) {
    const b = BUCKET[s.name];
    if (!b) continue;
    const cur = distMap.get(b.label) ?? { value: 0, color: b.color };
    distMap.set(b.label, { value: cur.value + s.value, color: b.color });
  }
  const distribution = [...distMap]
    .map(([name, x]) => ({ name, value: x.value, color: x.color }))
    .filter((x) => x.value > 0);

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
          distribution,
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
