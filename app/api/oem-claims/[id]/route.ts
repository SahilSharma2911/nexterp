import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { updateOemClaimSchema } from "@/modules/dms/oem-claims/schema";
import { updateOemClaim } from "@/lib/services/oem-claims";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    const values = updateOemClaimSchema.parse(await req.json());
    const row = await updateOemClaim(id, values);
    return NextResponse.json(row);
  } catch (e) {
    return errorResponse(e);
  }
}
