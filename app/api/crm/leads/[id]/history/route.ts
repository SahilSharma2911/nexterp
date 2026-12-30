import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { leadHistory } from "@/lib/services/crm-lead-history";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

// Everything that happened on the lead, newest first.
export async function GET(_req: NextRequest, { params }: Ctx) {
  try {
    const s = await getCrmScope();
    const { id } = await params;
    return NextResponse.json(await leadHistory(s, id));
  } catch (e) {
    return errorResponse(e);
  }
}
