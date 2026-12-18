import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { listSalespeople } from "@/lib/services/crm-leads";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const s = await getCrmScope();
    const dealerId = req.nextUrl.searchParams.get("dealer") || s.dealerId;
    if (!dealerId) return NextResponse.json([]);
    return NextResponse.json(await listSalespeople(s, dealerId));
  } catch (e) {
    return errorResponse(e);
  }
}
