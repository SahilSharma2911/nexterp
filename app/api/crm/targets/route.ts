import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { targetSchema } from "@/modules/crm/performance/schema";
import { setTarget, dealerPerformance } from "@/lib/services/crm-performance";
export const dynamic = "force-dynamic";
export async function PUT(req: NextRequest) {
  try {
    const v = targetSchema.parse(await req.json());
    await setTarget(v);
    return NextResponse.json(await dealerPerformance(v.period));
  } catch (e) { return errorResponse(e); }
}
