import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getSession } from "@/lib/auth";
import { reassignApprovalRequest } from "@/lib/services/approvals";

export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const session = await getSession();
    if (!session)
      return NextResponse.json({ message: "Not signed in" }, { status: 401 });
    const body = await req.json().catch(() => ({}));
    const assigneeUserId =
      typeof body?.assigneeUserId === "string" && body.assigneeUserId
        ? body.assigneeUserId
        : null;
    const assigneeRole =
      typeof body?.assigneeRole === "string" && body.assigneeRole
        ? body.assigneeRole
        : null;
    await reassignApprovalRequest(
      id,
      { assigneeUserId, assigneeRole },
      { id: session.id, role: session.role, name: session.name },
    );
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
