import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getSession } from "@/lib/auth";
import { pdiV2Schema } from "@/modules/dms/vehicles/lifecycle-schema";
import { portalRunPdi, portalSavePdiDraft } from "@/lib/services/portal-vehicle";

export const dynamic = "force-dynamic";

// Finalise the PDI (pass → PDI_DONE, fail → stays AT_DEALER for re-work).
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const session = await getSession();
    if (!session?.dealerId)
      return NextResponse.json({ message: "Not a dealer login" }, { status: 403 });
    const values = pdiV2Schema.parse(await req.json());
    const result = await portalRunPdi(session.dealerId, id, values, session.name);
    return NextResponse.json({ ok: true, ...result });
  } catch (e) {
    return errorResponse(e);
  }
}

// Save progress without finalising — the inspection is long, so the dealer can
// stop and resume later.
export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const session = await getSession();
    if (!session?.dealerId)
      return NextResponse.json({ message: "Not a dealer login" }, { status: 403 });
    const values = pdiV2Schema.parse(await req.json());
    const result = await portalSavePdiDraft(session.dealerId, id, values, session.name);
    return NextResponse.json({ ok: true, ...result });
  } catch (e) {
    return errorResponse(e);
  }
}
