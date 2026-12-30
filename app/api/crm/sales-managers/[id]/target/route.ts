import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { getManagerTarget, setManagerTarget } from "@/lib/services/crm-sales-manager-targets";
import { managerTargetSchema } from "@/modules/crm/salespeople/manager-target-schema";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

// A Seeka sales manager's monthly target and progress. Central reads anyone's
// and is the only one who can set it; a manager reads only their own.
export async function GET(req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    const period = req.nextUrl.searchParams.get("period") || undefined;
    return NextResponse.json(await getManagerTarget(await getCrmScope(), id, period));
  } catch (e) {
    return errorResponse(e);
  }
}

export async function PUT(req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    const s = await getCrmScope();
    const v = managerTargetSchema.parse(await req.json());
    return NextResponse.json(await setManagerTarget(s, id, v));
  } catch (e) {
    return errorResponse(e);
  }
}
