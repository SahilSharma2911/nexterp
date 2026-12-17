import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { dismissDuplicate, findDuplicates, mergeCustomers } from "@/lib/services/crm-duplicates";

export const dynamic = "force-dynamic";

const body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("merge"), keepId: z.string().uuid(), mergeId: z.string().uuid() }),
  z.object({ action: z.literal("dismiss"), aId: z.string().uuid(), bId: z.string().uuid() }),
]);

export async function GET() {
  try {
    return NextResponse.json(await findDuplicates(await getCrmScope()));
  } catch (e) {
    return errorResponse(e);
  }
}

// { action: "merge", keepId, mergeId } | { action: "dismiss", aId, bId }
export async function POST(req: NextRequest) {
  try {
    const s = await getCrmScope();
    const v = body.parse(await req.json());
    if (v.action === "merge") await mergeCustomers(s, v.keepId, v.mergeId);
    else await dismissDuplicate(s, v.aId, v.bId);
    return NextResponse.json(await findDuplicates(s));
  } catch (e) {
    return errorResponse(e);
  }
}
