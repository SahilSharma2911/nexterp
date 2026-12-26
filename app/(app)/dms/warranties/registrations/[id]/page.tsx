import { notFound } from "next/navigation";
import { getSession } from "@/lib/auth";
import { sessionCanWrite } from "@/lib/permissions";
import { getWarrantyRegistration } from "@/lib/services/warranty-registrations";
import { RegistrationDetail } from "@/modules/dms/warranty-registrations/registration-detail";

export const metadata = { title: "Warranty Registration at Sale · Seeka Motor" };
export const dynamic = "force-dynamic";

export default async function RegistrationDetailPage(props: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await props.params;
  const [r, session] = await Promise.all([getWarrantyRegistration(id), getSession()]);
  if (!r) notFound();
  const canWrite = !!session && sessionCanWrite(session, "dms");
  return <RegistrationDetail r={r} canWrite={canWrite} />;
}
