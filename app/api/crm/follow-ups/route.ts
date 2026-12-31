import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { followUpSchema } from "@/modules/crm/engagement/schema";
import { createFollowUp, listFollowUps } from "@/lib/services/crm-engagement";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const s = await getCrmScope();
    const sp = req.nextUrl.searchParams;
    return NextResponse.json(await listFollowUps(s, { scope: sp.get("scope") ?? undefined, mine: sp.get("mine") === "1", period: sp.get("period") ?? sp.get("month") ?? undefined }));
  } catch (e) {
    return errorResponse(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    const s = await getCrmScope();
    await createFollowUp(s, followUpSchema.parse(await req.json()));
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
