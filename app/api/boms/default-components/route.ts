import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getDefaultBomComponents } from "@/lib/services/bom";

export const dynamic = "force-dynamic";

// Components of a product's current default/active BoM — to pre-fill a new BoM.
export async function GET(req: NextRequest) {
  try {
    const itemId = req.nextUrl.searchParams.get("itemId");
    if (!itemId) return NextResponse.json([]);
    return NextResponse.json(await getDefaultBomComponents(itemId));
  } catch (e) {
    return errorResponse(e);
  }
}
