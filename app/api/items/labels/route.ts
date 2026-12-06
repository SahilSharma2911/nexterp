import { NextResponse, type NextRequest } from "next/server";
import { getItemLabels } from "@/lib/services/item-labels";
import { uuidList } from "@/lib/uuid";

export const dynamic = "force-dynamic";

// ?ids=a,b,c → those items; no ids → every active stock item.
export async function GET(req: NextRequest) {
  const raw = req.nextUrl.searchParams.get("ids");
  const ids = uuidList(raw);
  // ids were given but none valid → nothing to print (not "all items").
  if (raw && !ids.length) return NextResponse.json([]);
  return NextResponse.json(await getItemLabels(ids));
}
