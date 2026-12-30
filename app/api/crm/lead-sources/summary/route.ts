import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { leadSourceSummary } from "@/lib/services/meta-leads";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const days = Math.min(Math.max(Number(req.nextUrl.searchParams.get("days")) || 30, 1), 365);
    return NextResponse.json(await leadSourceSummary(await getCrmScope(), days));
  } catch (e) {
    return errorResponse(e);
  }
}
