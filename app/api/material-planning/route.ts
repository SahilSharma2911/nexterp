import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { bomRequirement } from "@/lib/services/material-planning";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const bomId = sp.get("bomId");
    if (!bomId)
      return NextResponse.json({ message: "bomId required" }, { status: 400 });
    const qty = Number(sp.get("qty")) || 1;
    const warehouseId = sp.get("warehouseId") ?? undefined;
    const data = await bomRequirement(bomId, qty, warehouseId);
    return NextResponse.json(data);
  } catch (e) {
    return errorResponse(e);
  }
}
