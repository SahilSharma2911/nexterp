import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { salesManagerSchema } from "@/modules/crm/performance/schema";
import { assignSalesManager, dealerPerformance } from "@/lib/services/crm-performance";

export const dynamic = "force-dynamic";

// Central assigns (or clears) the sales manager who looks after a dealer.
export async function PUT(req: NextRequest) {
  try {
    const s = await getCrmScope();
    const v = salesManagerSchema.parse(await req.json());
    await assignSalesManager(s, v.dealerId, v.userId);
    return NextResponse.json(await dealerPerformance(s, req.nextUrl.searchParams.get("period") ?? undefined));
  } catch (e) {
    return errorResponse(e);
  }
}
