import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { leadStats } from "@/lib/services/crm-leads";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json(await leadStats(await getCrmScope()));
  } catch (e) {
    return errorResponse(e);
  }
}
