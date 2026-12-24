import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { setLoginDisabled } from "@/lib/services/user-invites";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: NextRequest, { params }: Ctx) {
  try {
    const s = await getCrmScope();
    const { id } = await params;
    const v = z.object({ disabled: z.boolean() }).parse(await req.json());
    await setLoginDisabled(s, id, v.disabled);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
