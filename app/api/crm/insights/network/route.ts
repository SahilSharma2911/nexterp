import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { networkAnalytics } from "@/lib/services/crm-insights";

export const dynamic = "force-dynamic";

// Seeka central / region: the whole dealer network.
export async function GET(req: NextRequest) {
  try {
    const s = await getCrmScope();
    const sp = req.nextUrl.searchParams;
    const get = (k: string) => sp.get(k) || undefined;
    return NextResponse.json(
      await networkAnalytics(s, { from: get("from"), to: get("to"), regionId: get("region"), dealerId: get("dealer"), source: get("source"), model: get("model") }),
    );
  } catch (e) {
    return errorResponse(e);
  }
}
