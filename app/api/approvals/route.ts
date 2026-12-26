import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getSession } from "@/lib/auth";
import {
  listWaitingOnMe,
  listMyRequests,
  listHandledByMe,
} from "@/lib/services/approvals";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session) return NextResponse.json([], { status: 200 });
    const scope = new URL(req.url).searchParams.get("scope") ?? "waiting";
    const rows =
      scope === "mine"
        ? await listMyRequests(session.id)
        : scope === "handled"
          ? await listHandledByMe(session.id)
          : await listWaitingOnMe({
              id: session.id,
              role: session.role,
              name: session.name,
            });
    return NextResponse.json(rows);
  } catch (e) {
    return errorResponse(e);
  }
}
