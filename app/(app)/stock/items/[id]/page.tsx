import { ItemDetail } from "@/features/items/item-detail";
import { ItemMovements } from "@/features/items/item-movements";
import { getStockLedger } from "@/actions/reports";

export const metadata = { title: "Item · Seeka Motor" };
export const dynamic = "force-dynamic";

export default async function ItemDetailPage(props: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await props.params;
  const movements = await getStockLedger({ itemId: id });
  return (
    <>
      <ItemDetail itemId={id} />
      <ItemMovements rows={movements} />
    </>
  );
}
