import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getSession } from "@/lib/auth";
import { sessionCanApprove, DOC_AREA } from "@/lib/permissions";
import { approveSalesOrder } from "@/lib/services/sales-order";

export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const body = await req.json().catch(() => ({}));
    const session = await getSession();
    const perms = session
      ? {
          canApprove: sessionCanApprove(session, DOC_AREA.salesOrder),
          canApproveFinance: sessionCanApprove(session, "accounts"),
        }
      : { canApprove: false, canApproveFinance: false };
    await approveSalesOrder(id, {
      override: !!body?.override,
      approver: session?.email,
      approverRole: session?.role,
      actorId: session?.id,
      actorName: session?.name,
      perms,
    });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
