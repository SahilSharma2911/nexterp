import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getSession } from "@/lib/auth";
import { confirmDealerReceipt } from "@/lib/services/item-requests";

export const dynamic = "force-dynamic";

// The dealer confirms they received a dispatched allocation.
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await getSession();
    if (!session?.dealerId)
      return NextResponse.json({ message: "Not a dealer login" }, { status: 403 });
    const { id } = await params;
    const body = await req.json().catch(() => ({}));
    await confirmDealerReceipt(id, session.dealerId, body?.note ?? null);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
