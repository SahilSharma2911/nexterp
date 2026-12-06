import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getSession } from "@/lib/auth";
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
    return NextResponse.json(await approveItemRequest(id, decision, session?.name));
  } catch (e) {
    return errorResponse(e);
  }
}
