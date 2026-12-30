import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { listForms } from "@/lib/services/meta-leads";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Ctx) {
  try {
    const s = await getCrmScope();
    const { id } = await params;
    return NextResponse.json(await listForms(s, id));
  } catch (e) {
    return errorResponse(e);
  }
}
