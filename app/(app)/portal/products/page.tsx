import { redirect } from "next/navigation";

// Vehicles + Spare Parts merged into one "Shop" with tabs.
export default function PortalProductsPage() {
  redirect("/portal/shop?tab=vehicles");
}
