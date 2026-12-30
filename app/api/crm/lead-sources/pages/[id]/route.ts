import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { disconnectPage, updatePage } from "@/lib/services/meta-leads";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

const body = z.object({
  active: z.boolean().optional(),
  formIds: z.array(z.string().max(30)).max(50).optional().nullable(),
  defaultModel: z.string().trim().max(80).optional().nullable(),
  accessToken: z.string().trim().max(1000).optional().nullable(),
});

export async function PATCH(req: NextRequest, { params }: Ctx) {
  try {
    const s = await getCrmScope();
    const { id } = await params;
    return NextResponse.json(await updatePage(s, id, body.parse(await req.json())));
  } catch (e) {
    return errorResponse(e);
  }
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
  try {
    const s = await getCrmScope();
    const { id } = await params;
    await disconnectPage(s, id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
