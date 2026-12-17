import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { listCommunications, sendManual } from "@/lib/services/crm-comms";

export const dynamic = "force-dynamic";

const body = z.object({
  customerId: z.string().uuid(),
  leadId: z.string().uuid().optional().nullable(),
  channel: z.enum(["WHATSAPP", "SMS", "EMAIL"]),
  body: z.string().trim().min(1, "Write the message").max(1000),
  subject: z.string().trim().max(150).optional().nullable(),
});

export async function GET(req: NextRequest) {
  try {
    const s = await getCrmScope();
    const sp = req.nextUrl.searchParams;
    return NextResponse.json(
      await listCommunications(s, { customerId: sp.get("customer") || undefined, leadId: sp.get("lead") || undefined }),
    );
  } catch (e) {
    return errorResponse(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    const s = await getCrmScope();
    return NextResponse.json(await sendManual(s, body.parse(await req.json())), { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
