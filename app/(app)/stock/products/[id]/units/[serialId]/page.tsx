import { SerialDetail } from "@/features/serials/serial-detail";

export const metadata = { title: "Unit · Seeka Motor" };
export const dynamic = "force-dynamic";

// A single barcoded unit, shown under its product (not the standalone serials route).
export default async function ProductUnitPage({
  params,
}: {
  params: Promise<{ id: string; serialId: string }>;
}) {
  const { id, serialId } = await params;
  return (
    <SerialDetail serialId={serialId} backToItemId={id} basePath="/stock/products" />
  );
}
