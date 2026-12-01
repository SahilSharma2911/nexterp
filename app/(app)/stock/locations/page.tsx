import { redirect } from "next/navigation";

// Locations was merged into the Warehouses module.
export default function LocationsPage() {
  redirect("/stock/warehouses");
}
