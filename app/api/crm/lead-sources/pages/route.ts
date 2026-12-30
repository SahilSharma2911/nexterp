import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { connectPage, listPages } from "@/lib/services/meta-leads";

export const dynamic = "force-dynamic";

const body = z.object({
  pageId: z.string().trim().max(30),
  accessToken: z.string().trim().max(1000),
  /** Central only: the dealership it's for (empty = Seeka central). */
  dealerId: z.string().uuid().optional().nullable().or(z.literal("")),
  formIds: z.array(z.string().max(30)).max(50).optional().nullable(),
  defaultModel: z.string().trim().max(80).optional().nullable(),
});

export async function GET() {
  try {
    return NextResponse.json(await listPages(await getCrmScope()));
  } catch (e) {
    return errorResponse(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    const s = await getCrmScope();
    const v = body.parse(await req.json());
    return NextResponse.json(await connectPage(s, { ...v, dealerId: v.dealerId || null }), { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
