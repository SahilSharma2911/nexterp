import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-server";
import { getSession } from "@/lib/auth";
import { actOnActionRequest } from "@/lib/services/approvals";

export const dynamic = "force-dynamic";

const schema = z.object({
  action: z.enum(["start", "fulfil", "decline"]),
  note: z.string().trim().optional(),
  resultDocType: z.string().optional(),
  resultDocId: z.string().optional(),
});

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const session = await getSession();
    if (!session)
      return NextResponse.json({ message: "Not signed in" }, { status: 401 });
    const b = schema.parse(await req.json());
    await actOnActionRequest(
      id,
      b.action,
      { id: session.id, role: session.role, name: session.name },
      {
        note: b.note,
        resultDocType: b.resultDocType,
        resultDocId: b.resultDocId,
      },
    );
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
