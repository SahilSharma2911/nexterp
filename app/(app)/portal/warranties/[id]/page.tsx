import { redirect, notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getSession } from "@/lib/auth";
import { getDealerWarrantyDetail } from "@/lib/services/portal-warranties";
import { getWarrantyRegistration } from "@/lib/services/warranty-registrations";
import { RegistrationDetail } from "@/modules/dms/warranty-registrations/registration-detail";

export const metadata = { title: "Warranty · Seeka Motor" };
export const dynamic = "force-dynamic";

export default async function PortalWarrantyDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getSession();
  if (!session?.dealerId) redirect("/portal");

  const { id } = await params;
  // Tenant gate: only a certificate this dealer registered.
  const scoped = await getDealerWarrantyDetail(session.dealerId, id);
  if (!scoped) notFound();
  // Full detail — reuse the staff registration view, read-only for the dealer.
  const r = await getWarrantyRegistration(id);
  if (!r) notFound();

  return (
    <>
      <div className="mb-1 print:hidden">
        <Link
          href="/portal/warranties"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" /> Warranties
        </Link>
      </div>
      <RegistrationDetail
        r={r}
        canWrite={false}
        basePath="/portal/warranties"
        certHref={`/portal/warranties/${id}/certificate`}
        registerHref={null}
        showTermsLink={false}
      />
    </>
  );
}
