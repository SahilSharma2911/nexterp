import { NextResponse, type NextRequest } from "next/server";
import { itemAnalytics } from "@/lib/services/items";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  // ?type=FINISHED_GOOD scopes the analytics to products.
  const type = new URL(req.url).searchParams.get("type") || undefined;
  return NextResponse.json(await itemAnalytics({ operationalType: type }));
}
