import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { reviseSchema } from "@/modules/crm/sales/schema";
import { reviseQuotation } from "@/lib/services/crm-sales";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: NextRequest, { params }: Ctx) {
  try {
    const s = await getCrmScope();
    const { id } = await params;
    return NextResponse.json(await reviseQuotation(s, id, reviseSchema.parse(await req.json())), { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
