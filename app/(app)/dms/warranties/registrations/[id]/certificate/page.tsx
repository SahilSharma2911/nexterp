import { notFound } from "next/navigation";
import { getWarrantyRegistration } from "@/lib/services/warranty-registrations";
import { WarrantyCertificateSheet } from "@/modules/dms/warranty-registrations/certificate-sheet";

export const metadata = { title: "Warranty Certificate · Seeka Motor" };
export const dynamic = "force-dynamic";

export default async function CertificatePage(props: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await props.params;
  const r = await getWarrantyRegistration(id);
  if (!r) notFound();
  return <WarrantyCertificateSheet r={r} />;
}
