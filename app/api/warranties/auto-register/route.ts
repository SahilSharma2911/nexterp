import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getSession } from "@/lib/auth";
import { sessionCanWrite, sessionCanNav } from "@/lib/permissions";
import {
  isWarrantyAutoRegister,
  setWarrantyAutoRegister,
} from "@/lib/services/app-settings";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const session = await getSession();
    if (!session || !sessionCanNav(session, "dms"))
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    return NextResponse.json({ on: await isWarrantyAutoRegister() });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session || !sessionCanWrite(session, "dms"))
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    const body = await req.json().catch(() => ({}));
    await setWarrantyAutoRegister(body?.on === true);
    return NextResponse.json({ on: body?.on === true });
  } catch (e) {
    return errorResponse(e);
  }
}
