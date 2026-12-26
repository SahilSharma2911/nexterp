import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getSession } from "@/lib/auth";
import { sessionCanApprove, DOC_AREA } from "@/lib/permissions";
import { approveBom } from "@/lib/services/bom";

export const dynamic = "force-dynamic";

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const session = await getSession();
    // Whoever has Approve rights for Manufacturing (set in Role Access) may
    // release a BoM — by default Management and Oversight.
    if (!session || !sessionCanApprove(session, DOC_AREA.bom))
      return NextResponse.json(
        { message: "You don't have approval rights for Manufacturing." },
        { status: 403 },
      );
    await approveBom(id, session.email ?? undefined, {
      id: session.id,
      name: session.name,
    });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
