import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { managerActivity } from "@/lib/services/crm-sales-manager-targets";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

// What a Seeka sales manager has been doing, newest first.
// ?type=ASSIGNMENT|TARGET|ACTIVITY|FOLLOW_UP|STATUS|OTHER&from=YYYY-MM-DD&to=YYYY-MM-DD
export async function GET(req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    const q = req.nextUrl.searchParams;
    return NextResponse.json(await managerActivity(await getCrmScope(), id, { type: q.get("type"), from: q.get("from"), to: q.get("to") }));
  } catch (e) {
    return errorResponse(e);
  }
}
