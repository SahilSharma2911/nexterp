import Link from "next/link";
import { Plus } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { BookingsView } from "@/modules/crm/sales/bookings-view";
export const metadata = { title: "Bookings · Seeka CRM" };
export const dynamic = "force-dynamic";
export default function BookingsPage() {
  return (
    <>
      <PageHeader
        title="Bookings"
        subtitle="Booking to delivery — KYC, payment & finance, insurance, registration, PDI and handover"
        actions={
          <Button asChild size="sm">
            <Link href="/crm/bookings/new">
              <Plus className="size-4" />
              New Booking
            </Link>
          </Button>
        }
      />
      <BookingsView />
    </>
  );
}
