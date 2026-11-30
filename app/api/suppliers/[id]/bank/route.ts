import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { setSupplierBankVerified } from "@/lib/services/suppliers";

export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const body = await req.json().catch(() => ({}));
    await setSupplierBankVerified(id, !!body?.verified);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
