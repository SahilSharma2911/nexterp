import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-server";
import { getSession } from "@/lib/auth";
import { purchaseOrderFormSchema } from "@/features/purchase-order/schema";
import { revisePurchaseOrder } from "@/lib/services/purchase-order";

export const dynamic = "force-dynamic";

const schema = z.object({
  values: purchaseOrderFormSchema,
  note: z.string().trim().optional(),
});

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const { values, note } = schema.parse(await req.json());
    const session = await getSession();
    await revisePurchaseOrder(id, values, note, session?.email);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
