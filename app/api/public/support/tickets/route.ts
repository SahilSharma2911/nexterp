import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { errorResponse, HttpError } from "@/lib/api-server";
import { verifyApiKey } from "@/lib/services/crm-public";
import { raisePublicTicket } from "@/lib/services/crm-support-public";
import { assertBodySize, assertSameSite, isOwnUpload } from "@/lib/public-request";
import { CUSTOMER_TOPIC_KEYS } from "@/lib/complaint-rules";
import { attachmentSchema } from "@/modules/crm/complaints/schema";

export const dynamic = "force-dynamic";

// Customer-raised support ticket. Two callers:
//  • the company website's own form, server-to-server with an `x-api-key`;
//  • the hosted /support page on this site (no key — same-site only).
const body = z.object({
  name: z.string().trim().min(2, "Enter your name").max(120),
  mobile: z.string().trim().min(10, "Enter your 10-digit mobile number").max(20),
  email: z.string().trim().email("Enter a valid email").max(200).optional().nullable().or(z.literal("")),
  topic: z.enum(CUSTOMER_TOPIC_KEYS),
  reference: z.string().trim().max(60).optional().nullable(),
  subject: z.string().trim().min(3, "Describe the issue in a few words").max(200),
  description: z.string().trim().max(4000).optional().nullable(),
  urgent: z.boolean().optional(),
  consent: z.boolean().optional(),
  attachments: z.array(attachmentSchema).max(5).optional(),
  /** Honeypot — real people never fill this hidden field. */
  website: z.string().max(0, "Invalid request").optional().or(z.literal("")),
});

export async function POST(req: NextRequest) {
  try {
    assertBodySize(req, 32_000);
    const key = req.headers.get("x-api-key");
    if (key) await verifyApiKey(key);
    else assertSameSite(req);
    const v = body.parse(await req.json());
    // Files on a keyed request must be https links the website hosts; on the
    // hosted form they must come from our own upload endpoint.
    if (v.attachments?.some((a) => (key ? !a.url.startsWith("https://") : !isOwnUpload(a.url))))
      throw new HttpError(422, "Invalid attachment.");
    const r = await raisePublicTicket(
      { ...v, email: v.email || null },
      { channel: "WEBSITE", source: key ? "Website" : "Support form" },
    );
    return NextResponse.json(r, { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
