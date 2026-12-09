import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { testDriveSchema } from "@/modules/crm/engagement/schema";
import { scheduleTestDrive, listTestDrives } from "@/lib/services/crm-engagement";
export const dynamic = "force-dynamic";
export async function GET(req: NextRequest) {
  return NextResponse.json(await listTestDrives({ status: req.nextUrl.searchParams.get("status") ?? undefined }));
}
export async function POST(req: NextRequest) {
  try {
    const v = testDriveSchema.parse(await req.json());
    await scheduleTestDrive(v);
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (e) { return errorResponse(e); }
}
