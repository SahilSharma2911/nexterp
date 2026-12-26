import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { rejectPurchaseOrder } from "@/lib/services/purchase-order";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const body = await req.json().catch(() => ({}));
    const session = await getSession();
    await rejectPurchaseOrder(
      id,
      typeof body?.reason === "string" ? body.reason : undefined,
      session?.email,
      { id: session?.id, name: session?.name },
    );
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
