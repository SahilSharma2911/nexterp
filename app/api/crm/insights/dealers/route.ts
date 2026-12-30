import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { dealerList } from "@/lib/services/crm-dealer-list";

export const dynamic = "force-dynamic";

// Dealer Analytics list: every dealership (central) / the area's (region) with headline numbers.
export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    return NextResponse.json(
      await dealerList(await getCrmScope(), {
        days: Number(sp.get("days")) || 30,
        q: sp.get("q") || undefined,
        regionId: sp.get("region") || undefined,
        status: sp.get("status") || undefined,
        sort: sp.get("sort") || undefined,
      }),
    );
  } catch (e) {
    return errorResponse(e);
  }
}
