import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getSession } from "@/lib/auth";
import { sessionCanNav } from "@/lib/permissions";
import { listDealerAllocations } from "@/lib/services/dealer-stock";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session || !sessionCanNav(session, "stock"))
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    const dealer = req.nextUrl.searchParams.get("dealer") || undefined;
    return NextResponse.json(await listDealerAllocations(dealer));
  } catch (e) {
    return errorResponse(e);
  }
}
