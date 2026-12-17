import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { salespersonSchema } from "@/modules/crm/leads/schema";
import { getLead, setSalesperson } from "@/lib/services/crm-leads";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function PUT(req: NextRequest, { params }: Ctx) {
  try {
    const s = await getCrmScope();
    const { id } = await params;
    const { userId } = salespersonSchema.parse(await req.json());
    await setSalesperson(s, id, userId);
    return NextResponse.json(await getLead(s, id));
  } catch (e) {
    return errorResponse(e);
  }
}
