import { StockEntrySlip } from "@/features/stock-entry/stock-entry-slip";

export const metadata = { title: "Stock Entry · Slip · Seeka Motor" };
export const dynamic = "force-dynamic";

export default async function StockEntrySlipPage(props: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await props.params;
  return <StockEntrySlip id={id} />;
}
