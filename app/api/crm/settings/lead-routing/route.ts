import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { getRoutingSettings, saveRoutingSettings } from "@/lib/services/crm-routing-settings";

export const dynamic = "force-dynamic";

// How a lead is placed when several dealers serve its PIN — central only.
export async function GET() {
  try {
    return NextResponse.json(await getRoutingSettings(await getCrmScope()));
  } catch (e) {
    return errorResponse(e);
  }
}

export async function PUT(req: NextRequest) {
  try {
    return NextResponse.json(await saveRoutingSettings(await getCrmScope(), await req.json()));
  } catch (e) {
    return errorResponse(e);
  }
}
