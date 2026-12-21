import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getProductBom } from "@/lib/services/bom";

export const dynamic = "force-dynamic";

// A product's current BoM (named components) — for the product detail page.
export async function GET(req: NextRequest) {
  try {
    const itemId = req.nextUrl.searchParams.get("itemId");
    if (!itemId)
      return NextResponse.json({ bomId: null, bomName: null, version: null, status: null, components: [] });
    return NextResponse.json(await getProductBom(itemId));
  } catch (e) {
    return errorResponse(e);
  }
}
