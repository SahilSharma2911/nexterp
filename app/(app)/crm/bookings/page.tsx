import { PageHeader } from "@/components/page-header";
import { BookingsView } from "@/modules/crm/sales/bookings-view";
export const metadata = { title: "Bookings · Seeka CRM" };
export const dynamic = "force-dynamic";
export default function BookingsPage() {
  return (<><PageHeader title="Bookings" subtitle="Commercial intent — booking pipeline to delivery" /><BookingsView /></>);
}
