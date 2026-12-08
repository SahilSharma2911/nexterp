import { redirect } from "next/navigation";

// The Stock overview moved into the Dashboards section (Inventory & Supply).
export default function StockIndexPage() {
  redirect("/dashboards/inventory");
}
