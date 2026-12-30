import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { parseListParams } from "@/lib/api-list";
import { listCrmCustomers } from "@/lib/services/crm-leads";
import { createDirectCustomer, directCustomerSchema } from "@/lib/services/crm-direct-customers";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const s = await getCrmScope();
    return NextResponse.json(await listCrmCustomers(s, parseListParams(req.nextUrl.searchParams)));
  } catch (e) {
    return errorResponse(e);
  }
}

// Add a customer directly (a buyer ready to purchase — no lead pipeline).
export async function POST(req: NextRequest) {
  try {
    const s = await getCrmScope();
    return NextResponse.json(await createDirectCustomer(s, directCustomerSchema.parse(await req.json())), { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
