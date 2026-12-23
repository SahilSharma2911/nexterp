import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getSession } from "@/lib/auth";
import { sessionCanApprove, DOC_AREA } from "@/lib/permissions";
import { itemRequestDecisionSchema } from "@/features/item-requests/schema";
import { approveItemRequest } from "@/lib/services/item-requests";

export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const decision = itemRequestDecisionSchema.parse(await req.json().catch(() => ({})));
    const session = await getSession();
    // Approving a stock request is a checker action — gated on Stock approve
    // rights (default Management / Oversight / Finance).
    if (!session || !sessionCanApprove(session, DOC_AREA.itemRequest))
      return NextResponse.json(
        { message: "You don't have approval rights for Stock." },
        { status: 403 },
      );
    return NextResponse.json(await approveItemRequest(id, decision, session?.name));
  } catch (e) {
    return errorResponse(e);
  }
}
