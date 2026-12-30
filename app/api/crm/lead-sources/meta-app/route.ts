import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { getMetaApp, saveMetaApp } from "@/lib/services/meta-leads";

export const dynamic = "force-dynamic";

// The network's Meta app (central sets it up once).
const body = z.object({
  appId: z.string().trim().max(30),
  appSecret: z.string().trim().max(100).optional().nullable(),
  newVerifyToken: z.boolean().optional(),
});

export async function GET() {
  try {
    return NextResponse.json(await getMetaApp(await getCrmScope()));
  } catch (e) {
    return errorResponse(e);
  }
}

export async function PUT(req: NextRequest) {
  try {
    const s = await getCrmScope();
    return NextResponse.json(await saveMetaApp(s, body.parse(await req.json())));
  } catch (e) {
    return errorResponse(e);
  }
}
