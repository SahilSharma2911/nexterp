import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { syncPage } from "@/lib/services/meta-leads";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

// "Fetch missed leads": pull the page's recent leads straight from Meta.
const body = z.object({ days: z.number().int().min(1).max(90).optional() });

export async function POST(req: NextRequest, { params }: Ctx) {
  try {
    const s = await getCrmScope();
    const { id } = await params;
    const v = body.parse(await req.json().catch(() => ({})));
    return NextResponse.json(await syncPage(s, id, v.days ?? 7));
  } catch (e) {
    return errorResponse(e);
  }
}
