import { ClaimDetail } from "@/modules/dms/warranty-claims/claim-detail";
import { ClaimLineItems } from "@/modules/dms/warranty-claims/claim-line-items";
import { ClaimOemPanel } from "@/modules/dms/oem-claims/claim-oem-panel";

export const dynamic = "force-dynamic";

export default async function ClaimDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <div className="space-y-4">
      <ClaimDetail claimId={id} />
      <ClaimLineItems claimId={id} />
      <ClaimOemPanel claimId={id} />
    </div>
  );
}
