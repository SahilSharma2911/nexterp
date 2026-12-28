import { redirect } from "next/navigation";

// Eligibility checking is consolidated into one place — the Warranties
// "Eligibility Check" page (vehicle picker → full report). This duplicate
// claims-side checker now redirects there.
export default function EligibilityCheckPage() {
  redirect("/dms/warranties/eligibility");
}
