import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import {
  listNotifications,
  markAllRead,
  markOneRead,
} from "@/lib/services/crm-notifications";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json(await listNotifications(await getCrmScope()));
  } catch (e) {
    return errorResponse(e);
  }
}

// Marks read for the current user only. Body { id } marks one; empty marks all.
export async function PATCH(req: NextRequest) {
  try {
    const s = await getCrmScope();
    const body = await req.json().catch(() => ({}));
    const id = typeof body?.id === "string" ? body.id : null;
    if (id) await markOneRead(s, id);
    else await markAllRead(s);
    return NextResponse.json(await listNotifications(s));
  } catch (e) {
    return errorResponse(e);
  }
}
