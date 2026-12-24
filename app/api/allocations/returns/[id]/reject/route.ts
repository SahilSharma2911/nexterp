import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getSession } from "@/lib/auth";
import { sessionCanWrite } from "@/lib/permissions";
import { rejectReturn } from "@/lib/services/allocations";

export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const session = await getSession();
    if (!session || !sessionCanWrite(session, "stock"))
      return NextResponse.json(
        { error: "Only Store / Admin can reject a return" },
        { status: 403 },
      );
    const { note } = await req.json().catch(() => ({ note: undefined }));
    await rejectReturn(id, note);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
