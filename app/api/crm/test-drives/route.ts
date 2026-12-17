import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { testDriveSchema } from "@/modules/crm/engagement/schema";
import { listTestDrives, scheduleTestDrive } from "@/lib/services/crm-engagement";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const s = await getCrmScope();
    const sp = req.nextUrl.searchParams;
    return NextResponse.json(await listTestDrives(s, { status: sp.get("status") ?? undefined, upcoming: sp.get("upcoming") === "1" }));
  } catch (e) {
    return errorResponse(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    const s = await getCrmScope();
    await scheduleTestDrive(s, testDriveSchema.parse(await req.json()));
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
