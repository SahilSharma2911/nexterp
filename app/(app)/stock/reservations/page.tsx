import { PageHeader } from "@/components/page-header";
import { getReservationSummary } from "@/lib/services/stock-reports";
import { ReservationOverview } from "@/features/stock-reports/summaries";
import { NewButton } from "@/components/new-button";
import { ReservationsTable } from "@/features/reservations/reservations-table";

export const metadata = { title: "Reservations · Seeka Motor" };

export const dynamic = "force-dynamic";

export default async function ReservationsPage() {
  const summary = await getReservationSummary();
  return (
    <>
      <PageHeader
        title="Stock Reservations"
        subtitle="Stock held for manufacturing, dealers and independent customers"
        actions={
          <NewButton
            href="/stock/reservations/new"
            label="Reserve Stock"
            area="stock"
          />
        }
      />
      <div className="space-y-4">
        <ReservationOverview s={summary} />
        <ReservationsTable />
      </div>
    </>
  );
}
