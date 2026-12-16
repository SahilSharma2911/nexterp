import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-server";
import { getItemRequest, setItemRequestParty } from "@/lib/services/item-requests";

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const r = await getItemRequest(id);
  if (!r) return NextResponse.json({ message: "Item request not found" }, { status: 404 });
  return NextResponse.json(r);
}

const partySchema = z.object({
  customerId: z.string().optional().nullable(),
  targetWarehouseId: z.string().optional().nullable(),
});

// PATCH /api/item-requests/:id — set the customer / dealer warehouse on an open
// request (so it can be supplied at fulfilment time, not only at creation).
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const values = partySchema.parse(await req.json());
    const r = await setItemRequestParty(id, values);
    return NextResponse.json(r);
  } catch (e) {
    return errorResponse(e);
  }
}
