import { NextResponse } from "next/server";
import { exportItemsCsv } from "@/lib/services/items";

export const dynamic = "force-dynamic";

export async function GET() {
  const csv = await exportItemsCsv();
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="items.csv"',
    },
  });
}
