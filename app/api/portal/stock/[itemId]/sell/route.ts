import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-server";
import { getSession } from "@/lib/auth";
import { portalSellPart } from "@/lib/services/portal-sell";

export const dynamic = "force-dynamic";

const sellSchema = z.object({
  customerId: z.string().trim().optional().nullable(),
  customerName: z.string().trim().min(2, "Customer name is required"),
  qty: z.coerce.number().positive("Quantity must be greater than zero"),
  unitPrice: z.coerce.number().min(0, "Unit price can't be negative"),
});

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ itemId: string }> },
) {
  try {
    const { itemId } = await params;
    const session = await getSession();
    if (!session?.dealerId)
      return NextResponse.json({ message: "Not a dealer login" }, { status: 403 });
    const values = sellSchema.parse(await req.json());
    await portalSellPart(session.dealerId, itemId, values, session.name);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
