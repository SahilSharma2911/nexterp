import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-server";
import { getSession } from "@/lib/auth";
import { portalSetVehicleDocuments } from "@/lib/services/portal-vehicle";

export const dynamic = "force-dynamic";

const schema = z.object({ documents: z.array(z.string()).default([]) });

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const session = await getSession();
    if (!session?.dealerId)
      return NextResponse.json({ message: "Not a dealer login" }, { status: 403 });
    const { documents } = schema.parse(await req.json());
    await portalSetVehicleDocuments(session.dealerId, id, documents);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
