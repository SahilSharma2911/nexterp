import { BomPrintSheet } from "@/features/bom/bom-print-sheet";

export const metadata = { title: "BOM · Print · Seeka Motor" };

export default async function BomPrintPage(props: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await props.params;
  return <BomPrintSheet bomId={id} />;
}
