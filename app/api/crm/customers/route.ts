import { NextResponse, type NextRequest } from "next/server";
import { parseListParams } from "@/lib/api-list";
import { listCrmCustomers } from "@/lib/services/crm-leads";
export const dynamic = "force-dynamic";
export async function GET(req: NextRequest) {
  return NextResponse.json(await listCrmCustomers(parseListParams(req.nextUrl.searchParams)));
}
