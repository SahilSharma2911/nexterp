import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getMaterialPlanRun } from "@/lib/services/material-planning";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    const run = await getMaterialPlanRun(id);
    if (!run)
      return NextResponse.json({ message: "Plan run not found" }, { status: 404 });
    return NextResponse.json(run);
  } catch (e) {
    return errorResponse(e);
  }
}
