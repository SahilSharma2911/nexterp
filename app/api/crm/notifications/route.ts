import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { listNotifications, markAllRead } from "@/lib/services/crm-notifications";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json(await listNotifications(await getCrmScope()));
  } catch (e) {
    return errorResponse(e);
  }
}

// Marks read for the current user only.
export async function PATCH() {
  try {
    const s = await getCrmScope();
    await markAllRead(s);
    return NextResponse.json(await listNotifications(s));
  } catch (e) {
    return errorResponse(e);
  }
}
