import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { convertLeadToCustomer } from "@/lib/services/crm-conversion";

export const dynamic = "force-dynamic";

// Convert a lead into a customer (confirming the details warranty needs).
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    return NextResponse.json(await convertLeadToCustomer(await getCrmScope(), id, await req.json()));
  } catch (e) {
    return errorResponse(e);
  }
}
