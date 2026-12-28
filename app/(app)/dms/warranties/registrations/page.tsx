import { redirect } from "next/navigation";

// The certificate list is now the main Warranties page — this list merged into
// it. Individual certificate detail still lives at /registrations/[id].
export default function WarrantyRegistrationsPage() {
  redirect("/dms/warranties");
}
