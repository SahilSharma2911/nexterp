import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-server";
import { getSession } from "@/lib/auth";
import { createActionRequest } from "@/lib/services/approvals";

export const dynamic = "force-dynamic";

const schema = z.object({
  requestType: z.string().min(1),
  subject: z.string().trim().min(1, "Say what you need"),
  forTitle: z.string().trim().min(1, "Say what it's for"),
  details: z.string().trim().optional(),
  refItemId: z.string().optional(), // product/item this is about
  draft: z.any().optional(), // optional pre-filled doc draft
  // "role:PRODUCTION" (team), a userId (person), or "" (use the type's team).
  sendTo: z.string().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session)
      return NextResponse.json({ message: "Not signed in" }, { status: 401 });
    const b = schema.parse(await req.json());
    const sendTo = b.sendTo ?? "";
    const assigneeRole = sendTo.startsWith("role:") ? sendTo.slice(5) : null;
    const assigneeUserId = sendTo && !assigneeRole ? sendTo : null;
    const r = await createActionRequest({
      requestType: b.requestType,
      subject: b.subject,
      forTitle: b.forTitle,
      details: b.details,
      refItemId: b.refItemId || null,
      draft: b.draft ?? null,
      assigneeRole,
      assigneeUserId,
      requestedById: session.id,
      requestedByName: session.name,
    });
    return NextResponse.json(r, { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
