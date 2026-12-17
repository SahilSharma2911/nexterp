import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { crmCalendar } from "@/lib/services/crm-escalation";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const s = await getCrmScope();
    const sp = req.nextUrl.searchParams;
    const d = new Date();
    const month = sp.get("month") || `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    return NextResponse.json(await crmCalendar(s, month, { mine: sp.get("mine") === "1" }));
  } catch (e) {
    return errorResponse(e);
  }
}
