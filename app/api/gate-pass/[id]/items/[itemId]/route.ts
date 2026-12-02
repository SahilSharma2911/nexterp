import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getSession } from "@/lib/auth";
import { updateGpItemSchema } from "@/modules/dms/gate-pass/schema";
import { updateGatePassItem } from "@/lib/services/gate-pass";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string; itemId: string }> };

export async function PATCH(req: NextRequest, { params }: Ctx) {
  try {
    const { itemId } = await params;
    const values = updateGpItemSchema.parse(await req.json());
    const session = await getSession();
    const row = await updateGatePassItem(itemId, values, session?.name);
    return NextResponse.json(row);
  } catch (e) {
    return errorResponse(e);
  }
}
