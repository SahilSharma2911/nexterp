import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { getEmailSettings, saveEmailSettings } from "@/lib/services/email-settings";

export const dynamic = "force-dynamic";

// SMTP settings for the caller's scope: central, or their own dealership.
const body = z.object({
  host: z.string().trim().min(3).max(200),
  port: z.number().int().min(1).max(65535),
  secure: z.boolean(),
  username: z.string().trim().min(1).max(200),
  password: z.string().max(500).optional().nullable(),
  fromName: z.string().trim().max(120),
  fromEmail: z.string().trim().max(200),
  replyTo: z.string().trim().max(200).optional().nullable(),
  active: z.boolean(),
});

export async function GET() {
  try {
    return NextResponse.json(await getEmailSettings(await getCrmScope()));
  } catch (e) {
    return errorResponse(e);
  }
}

export async function PUT(req: NextRequest) {
  try {
    const s = await getCrmScope();
    return NextResponse.json(await saveEmailSettings(s, body.parse(await req.json())));
  } catch (e) {
    return errorResponse(e);
  }
}
