import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { prReturnSchema } from "@/features/purchase-receipt/schema";
import { returnPurchaseReceiptItems } from "@/lib/services/purchase-receipt";

export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const { lines } = prReturnSchema.parse(await req.json());
    await returnPurchaseReceiptItems(id, lines);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
