import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getSession } from "@/lib/auth";
import { approveBom } from "@/lib/services/bom";

export const dynamic = "force-dynamic";

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const session = await getSession();
    // The Super Admin or a Director approves & releases a BoM (Production / R&D
    // draft + submit, but the approval gate is approver-only).
    if (session?.role !== "ADMIN" && session?.role !== "DIRECTOR")
      return NextResponse.json(
        { message: "Only a Super Admin or Director can approve & release a BoM." },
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
