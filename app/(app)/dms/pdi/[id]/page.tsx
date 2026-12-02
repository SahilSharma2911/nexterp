import { PdiDetail } from "@/modules/dms/pdi/pdi-detail";

export const dynamic = "force-dynamic";

export default async function PdiDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <PdiDetail pdiId={id} />;
}
