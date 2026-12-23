import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-server";
import { canWriteServer, getSession } from "@/lib/auth";
import { createAllocationTrade } from "@/lib/services/allocation-trade";
import { TRADE_PURPOSES } from "@/features/allocation-trade/schema";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  purpose: z.enum(TRADE_PURPOSES),
  dealerWarehouseId: z.string().optional().nullable(),
  customerId: z.string().optional().nullable(),
  warrantyClaimId: z.string().optional().nullable(),
  reference: z.string().trim().optional().nullable(),
  remarks: z.string().trim().optional().nullable(),
  items: z
    .array(z.object({ itemId: z.string().min(1), qty: z.number().positive(), rate: z.number().optional().nullable() }))
    .min(1, "Add at least one item"),
});

export async function POST(req: NextRequest) {
  try {
    if (!(await canWriteServer("stock")))
      return NextResponse.json({ message: "Forbidden" }, { status: 403 });
    const session = await getSession();
    const body = bodySchema.parse(await req.json());
    const result = await createAllocationTrade(body, session?.email);
    return NextResponse.json(result, { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
