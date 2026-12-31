import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { customerFollowUps } from "@/lib/services/crm-engagement";

export const dynamic = "force-dynamic";

// A customer's follow-ups (calls / WhatsApp, done ones with what happened + recording).
export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    return NextResponse.json(await customerFollowUps(await getCrmScope(), id));
  } catch (e) {
    return errorResponse(e);
  }
}
