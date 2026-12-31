import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { salespersonDetail } from "@/lib/services/crm-salespeople";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    const days = Number(req.nextUrl.searchParams.get("days")) || 30;
    return NextResponse.json(await salespersonDetail(await getCrmScope(), id, days, req.nextUrl.searchParams.get("period")));
  } catch (e) {
    return errorResponse(e);
  }
}
