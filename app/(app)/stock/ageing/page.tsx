import { redirect } from "next/navigation";

// Stock Ageing was merged into Stock Balance (age columns + age-band filter).
// Keep this route as a redirect so old links/bookmarks land on the slow-movers.
export default function StockAgeingPage() {
  redirect("/stock/balance?bucket=180%2B");
}
