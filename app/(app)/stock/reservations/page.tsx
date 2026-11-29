import { PageHeader } from "@/components/page-header";
import { NewButton } from "@/components/new-button";
import { ReservationsTable } from "@/features/reservations/reservations-table";

export const metadata = { title: "Reservations · Seeka Motor" };

export const dynamic = "force-dynamic";

export default function ReservationsPage() {
  return (
    <>
      <PageHeader
        title="Stock Reservations"
        subtitle="Soft holds on available stock for work / sales orders"
        actions={
          <NewButton
            href="/stock/reservations/new"
            label="Reserve Stock"
            area="stock"
          />
        }
      />
      <ReservationsTable />
    </>
  );
}
