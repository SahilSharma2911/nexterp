import { SerialDetail } from "@/features/serials/serial-detail";

export const metadata = { title: "Unit · Seeka Motor" };
export const dynamic = "force-dynamic";

export default async function ProductItemUnitPage({
  params,
}: {
  params: Promise<{ id: string; serialId: string }>;
}) {
  const { id, serialId } = await params;
  return (
    <SerialDetail serialId={serialId} backToItemId={id} basePath="/stock/product-items" />
  );
}
