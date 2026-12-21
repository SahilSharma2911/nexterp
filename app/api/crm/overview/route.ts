import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { crmOverview } from "@/lib/services/crm-overview";

export const dynamic = "force-dynamic";

// CRM command centre — everything happening in the viewer's part of the CRM.
export async function GET(req: NextRequest) {
  try {
    const s = await getCrmScope();
    return NextResponse.json(await crmOverview(s, { days: Number(req.nextUrl.searchParams.get("days")) || null }));
  } catch (e) {
    return errorResponse(e);
  }
}
