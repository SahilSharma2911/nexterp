import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { setClaimBorneBy } from "@/lib/services/claim-lines";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    const { borneBy } = (await req.json()) as { borneBy: string | null };
    await setClaimBorneBy(id, borneBy);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
