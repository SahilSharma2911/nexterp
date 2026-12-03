import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import {
  bomRequirement,
  saveMaterialPlanRun,
} from "@/lib/services/material-planning";
import { getSession } from "@/lib/auth";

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

// Freeze the current requirement to a saved snapshot.
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    if (!body?.bomId)
      return NextResponse.json({ message: "bomId required" }, { status: 400 });
    const user = await getSession();
    const res = await saveMaterialPlanRun({
      bomId: body.bomId,
      targetQty: Number(body.targetQty) || 1,
      warehouseId: body.warehouseId || null,
      requiredBy: body.requiredBy || null,
      note: body.note || null,
      runBy: user?.email ?? null,
    });
    return NextResponse.json(res, { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
