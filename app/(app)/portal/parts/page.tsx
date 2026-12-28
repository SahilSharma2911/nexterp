import { redirect } from "next/navigation";

// Vehicles + Spare Parts merged into one "Shop" with tabs. Item detail still
// lives at /portal/parts/[id].
export default function PortalPartsPage() {
  redirect("/portal/shop?tab=parts");
}
