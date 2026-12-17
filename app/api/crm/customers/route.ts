import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { parseListParams } from "@/lib/api-list";
import { listCrmCustomers } from "@/lib/services/crm-leads";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const s = await getCrmScope();
    return NextResponse.json(await listCrmCustomers(s, parseListParams(req.nextUrl.searchParams)));
  } catch (e) {
    return errorResponse(e);
  }
}
