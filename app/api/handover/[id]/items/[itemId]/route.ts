import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getSession } from "@/lib/auth";
import { updateHandoverItemSchema } from "@/modules/dms/handover/schema";
import { updateHandoverItem } from "@/lib/services/handover";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string; itemId: string }> };

export async function PATCH(req: NextRequest, { params }: Ctx) {
  try {
    const { itemId } = await params;
    const values = updateHandoverItemSchema.parse(await req.json());
    const session = await getSession();
    const row = await updateHandoverItem(itemId, values, session?.name);
    return NextResponse.json(row);
  } catch (e) {
    return errorResponse(e);
  }
}
