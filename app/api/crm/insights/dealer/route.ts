import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { dealerAnalytics } from "@/lib/services/crm-insights";

export const dynamic = "force-dynamic";

// One dealership: a dealer login sees its own; central / region pick a dealer.
export async function GET(req: NextRequest) {
  try {
    const s = await getCrmScope();
    const sp = req.nextUrl.searchParams;
    const get = (k: string) => sp.get(k) || undefined;
    return NextResponse.json(
      await dealerAnalytics(s, { from: get("from"), to: get("to"), dealerId: get("dealer"), source: get("source"), model: get("model"), salespersonId: get("salesperson") }),
    );
  } catch (e) {
    return errorResponse(e);
  }
}
