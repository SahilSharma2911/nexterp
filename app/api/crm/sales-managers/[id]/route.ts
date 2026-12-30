import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { salesManagerDetail } from "@/lib/services/crm-sales-managers";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

// One sales manager: profile, their dealers vs target, and their to-do list.
// Central sees anyone; a manager only themself.
export async function GET(req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    const period = req.nextUrl.searchParams.get("period") || undefined;
    return NextResponse.json(await salesManagerDetail(await getCrmScope(), id, period));
  } catch (e) {
    return errorResponse(e);
  }
}
