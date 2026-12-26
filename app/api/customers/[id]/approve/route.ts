import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getSession } from "@/lib/auth";
import { sessionCanApprove } from "@/lib/permissions";
import { approveCustomer } from "@/lib/services/customers";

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
          canApprove: sessionCanApprove(session, "selling"),
          canApproveFinance: sessionCanApprove(session, "accounts"),
        }
      : { canApprove: false, canApproveFinance: false };
    await approveCustomer(id, session?.email, session?.role, perms);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
