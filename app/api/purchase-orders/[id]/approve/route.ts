import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getSession } from "@/lib/auth";
import { sessionCanApprove, DOC_AREA } from "@/lib/permissions";
import { approvePurchaseOrder } from "@/lib/services/purchase-order";

export const dynamic = "force-dynamic";

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const session = await getSession();
    const perms = session
      ? {
          canApprove: sessionCanApprove(session, DOC_AREA.purchaseOrder),
          canApproveFinance: sessionCanApprove(session, "accounts"),
        }
      : { canApprove: false, canApproveFinance: false };
    await approvePurchaseOrder(
      id,
      session?.email,
      session?.role,
      { id: session?.id, name: session?.name },
      perms,
    );
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
