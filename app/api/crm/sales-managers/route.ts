import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { listSalesManagers } from "@/lib/services/crm-sales-managers";

export const dynamic = "force-dynamic";

// Seeka's own sales managers with their dealers' month (central only).
export async function GET(req: NextRequest) {
  try {
    const period = req.nextUrl.searchParams.get("period") || undefined;
    return NextResponse.json(await listSalesManagers(await getCrmScope(), period));
  } catch (e) {
    return errorResponse(e);
  }
}
