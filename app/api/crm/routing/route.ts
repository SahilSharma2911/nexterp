import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { routingDashboard } from "@/lib/services/crm-dashboards";

export const dynamic = "force-dynamic";

// Lead routing dashboard: auto vs manual vs unassigned, assignment time,
// dealer acceptance, region split and the latest routing decisions.
export async function GET(req: NextRequest) {
  try {
    const s = await getCrmScope();
    const q = req.nextUrl.searchParams;
    return NextResponse.json(await routingDashboard(s, { days: Number(q.get("days")) || null, regionId: q.get("regionId") }));
  } catch (e) {
    return errorResponse(e);
  }
}
