import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { parseListParams } from "@/lib/api-list";
import { customerFilterOptions, customerStats, listCrmCustomers } from "@/lib/services/crm-leads";
import { createDirectCustomer, directCustomerSchema } from "@/lib/services/crm-direct-customers";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const s = await getCrmScope();
    const sp = req.nextUrl.searchParams;
    if (sp.get("options") === "1") return NextResponse.json(await customerFilterOptions(s));
    if (sp.get("stats") === "1") return NextResponse.json(await customerStats(s));
    return NextResponse.json(
      await listCrmCustomers(s, parseListParams(sp), {
        stage: sp.get("stage") ?? undefined,
        source: sp.get("source") ?? undefined,
        origin: sp.get("origin") ?? undefined,
        dealerId: sp.get("dealer") ?? undefined,
        details: sp.get("details") ?? undefined,
        consent: sp.get("consent") ?? undefined,
        days: Number(sp.get("days")) || undefined,
      }),
    );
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
