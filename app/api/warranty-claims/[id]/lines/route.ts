import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { setLinesSchema } from "@/modules/dms/warranty-claims/lines-schema";
import { getClaimLines, setClaimLines } from "@/lib/services/claim-lines";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  return NextResponse.json(await getClaimLines(id));
}

export async function PUT(req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    const values = setLinesSchema.parse(await req.json());
    await setClaimLines(id, values);
    return NextResponse.json(await getClaimLines(id));
  } catch (e) {
    return errorResponse(e);
  }
}
