import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { dealerPerformance } from "@/lib/services/crm-performance";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const s = await getCrmScope();
    return NextResponse.json(await dealerPerformance(s, req.nextUrl.searchParams.get("period") ?? undefined));
  } catch (e) {
    return errorResponse(e);
  }
}
