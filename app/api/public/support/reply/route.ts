import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { errorResponse, HttpError } from "@/lib/api-server";
import { replyPublicTicket } from "@/lib/services/crm-support-public";
import { assertBodySize, assertSameSite, isOwnUpload } from "@/lib/public-request";
import { attachmentSchema } from "@/modules/crm/complaints/schema";

export const dynamic = "force-dynamic";

// The customer answers "we need something from you" on the track page.
const body = z.object({
  ticket: z.string().trim().min(3).max(40),
  mobile: z.string().trim().min(10).max(20),
  message: z.string().trim().min(2, "Write your reply").max(2000),
  attachments: z.array(attachmentSchema).max(5).optional(),
});

export async function POST(req: NextRequest) {
  try {
    assertBodySize(req, 16_000);
    assertSameSite(req);
    const v = body.parse(await req.json());
    if (v.attachments?.some((a) => !isOwnUpload(a.url))) throw new HttpError(422, "Invalid attachment.");
    return NextResponse.json(await replyPublicTicket(v.ticket, v.mobile, v.message, v.attachments ?? []));
  } catch (e) {
    return errorResponse(e);
  }
}
