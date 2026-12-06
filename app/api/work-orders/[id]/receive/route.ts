import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { receiveFgSchema } from "@/features/work-order/schema";
import { receiveWorkOrderFG } from "@/lib/services/work-order";

export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const body = await req.json().catch(() => ({}));
    const { qty, rejectedQty } = receiveFgSchema.parse(body ?? {});
    await receiveWorkOrderFG(id, qty, rejectedQty);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
