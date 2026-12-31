import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { listSalespeople } from "@/lib/services/crm-salespeople";

export const dynamic = "force-dynamic";

// Salespeople with their performance (central: all; region: area; dealer owner / manager: own team).
export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    return NextResponse.json(
      await listSalespeople(await getCrmScope(), {
        days: Number(sp.get("days")) || 30,
        period: sp.get("period") || undefined,
        dealerId: sp.get("dealer") || undefined,
        q: sp.get("q") || undefined,
        status: sp.get("status") || undefined,
        sort: sp.get("sort") || undefined,
      }),
    );
  } catch (e) {
    return errorResponse(e);
  }
}
