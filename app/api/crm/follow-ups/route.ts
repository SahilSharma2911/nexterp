import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { followUpSchema } from "@/modules/crm/engagement/schema";
import { createFollowUp, listFollowUps } from "@/lib/services/crm-engagement";
export const dynamic = "force-dynamic";
export async function GET(req: NextRequest) {
  return NextResponse.json(await listFollowUps({ scope: req.nextUrl.searchParams.get("scope") ?? undefined }));
}
export async function POST(req: NextRequest) {
  try {
    const v = followUpSchema.parse(await req.json());
    await createFollowUp(v);
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (e) { return errorResponse(e); }
}
