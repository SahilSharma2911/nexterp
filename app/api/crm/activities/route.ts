import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { addActivitySchema } from "@/modules/crm/engagement/schema";
import { addActivity } from "@/lib/services/crm-engagement";
export const dynamic = "force-dynamic";
export async function POST(req: NextRequest) {
  try {
    const v = addActivitySchema.parse(await req.json());
    await addActivity(v);
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (e) { return errorResponse(e); }
}
