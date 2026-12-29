import { redirect, notFound } from "next/navigation";
import { getSession } from "@/lib/auth";
import { getDealerWarrantyDetail } from "@/lib/services/portal-warranties";
import { getWarrantyRegistration } from "@/lib/services/warranty-registrations";
import { WarrantyCertificateSheet } from "@/modules/dms/warranty-registrations/certificate-sheet";

export const metadata = { title: "Warranty Certificate · Seeka Motor" };
export const dynamic = "force-dynamic";

export default async function PortalCertificatePage(props: {
  params: Promise<{ id: string }>;
}) {
  const session = await getSession();
  if (!session?.dealerId) redirect("/portal");

  const { id } = await props.params;
  // Tenant gate: only a certificate this dealer registered.
  const scoped = await getDealerWarrantyDetail(session.dealerId, id);
  if (!scoped) notFound();
  const r = await getWarrantyRegistration(id);
  if (!r) notFound();

  return <WarrantyCertificateSheet r={r} />;
}
