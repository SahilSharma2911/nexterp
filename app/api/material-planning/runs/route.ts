import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { listMaterialPlanRuns } from "@/lib/services/material-planning";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const runs = await listMaterialPlanRuns();
    return NextResponse.json({ runs });
  } catch (e) {
    return errorResponse(e);
  }
}
