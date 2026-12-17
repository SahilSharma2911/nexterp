import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { quotationStatusSchema } from "@/modules/crm/sales/schema";
import { updateQuotationStatus } from "@/lib/services/crm-sales";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: NextRequest, { params }: Ctx) {
  try {
    const s = await getCrmScope();
    const { id } = await params;
    const { status } = quotationStatusSchema.parse(await req.json());
    await updateQuotationStatus(s, id, status);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
