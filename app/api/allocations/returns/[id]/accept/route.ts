import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getSession } from "@/lib/auth";
import { sessionCanWrite } from "@/lib/permissions";
import { acceptReturn } from "@/lib/services/allocations";

export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const session = await getSession();
    // Accepting a return moves stock — a Stock/Admin action, not the team's.
    if (!session || !sessionCanWrite(session, "stock"))
      return NextResponse.json(
        { error: "Only Store / Admin can accept a return" },
        { status: 403 },
      );
    const body = await req.json().catch(() => ({}));
    const mode = body?.mode === "replace" ? "replace" : "scrap";
    return NextResponse.json(
      await acceptReturn(id, { mode, note: body?.note }, session.email),
    );
  } catch (e) {
    return errorResponse(e);
  }
}
