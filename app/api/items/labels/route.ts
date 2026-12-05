import { NextResponse, type NextRequest } from "next/server";
import { getItemLabels } from "@/lib/services/item-labels";

export const dynamic = "force-dynamic";

// ?ids=a,b,c → those items; no ids → every active stock item.
export async function GET(req: NextRequest) {
  const raw = req.nextUrl.searchParams.get("ids") ?? "";
  const ids = raw.split(",").map((s) => s.trim()).filter(Boolean);
  return NextResponse.json(await getItemLabels(ids));
}
