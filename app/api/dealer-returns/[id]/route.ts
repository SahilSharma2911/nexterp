import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getSession } from "@/lib/auth";
import { sessionCanNav } from "@/lib/permissions";
import { getDealerReturn } from "@/lib/services/dealer-returns";

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const session = await getSession();
    if (!session || !sessionCanNav(session, "stock"))
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    const row = await getDealerReturn(id);
    if (!row) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json(row);
  } catch (e) {
    return errorResponse(e);
  }
}
