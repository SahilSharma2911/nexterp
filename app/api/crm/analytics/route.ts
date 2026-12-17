import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { crmAnalytics } from "@/lib/services/crm-analytics";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const s = await getCrmScope();
    const sp = req.nextUrl.searchParams;
    const get = (k: string) => sp.get(k) || undefined;
    return NextResponse.json(
      await crmAnalytics(s, {
        from: get("from"), to: get("to"), regionId: get("region"), dealerId: get("dealer"),
        source: get("source"), model: get("model"), salespersonId: get("salesperson"),
      }),
    );
  } catch (e) {
    return errorResponse(e);
  }
}
