import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { targetSchema } from "@/modules/crm/performance/schema";
import { dealerPerformance, setTarget } from "@/lib/services/crm-performance";

export const dynamic = "force-dynamic";

export async function PUT(req: NextRequest) {
  try {
    const s = await getCrmScope();
    const v = targetSchema.parse(await req.json());
    await setTarget(s, v);
    return NextResponse.json(await dealerPerformance(s, v.period));
  } catch (e) {
    return errorResponse(e);
  }
}
