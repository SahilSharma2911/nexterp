import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { createOemClaimSchema } from "@/modules/dms/oem-claims/schema";
import {
  createOemClaim,
  listOemClaimsForClaim,
} from "@/lib/services/oem-claims";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  return NextResponse.json(await listOemClaimsForClaim(id));
}

export async function POST(req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    const body = await req.json();
    const values = createOemClaimSchema.parse({ ...body, claimId: id });
    await createOemClaim(values);
    return NextResponse.json(await listOemClaimsForClaim(id), { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
