import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getRoleMatrix, saveRoleMatrix } from "@/lib/services/rbac";

export const dynamic = "force-dynamic";

// Admin-only (enforced in the proxy via isAdminOnlyPath).
export async function GET() {
  try {
    return NextResponse.json({ matrix: await getRoleMatrix(true) });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function PUT(req: NextRequest) {
  try {
    const body = await req.json();
    if (!Array.isArray(body?.updates))
      return NextResponse.json({ message: "updates[] required" }, { status: 400 });
    await saveRoleMatrix(body.updates);
    return NextResponse.json({ matrix: await getRoleMatrix(true) });
  } catch (e) {
    return errorResponse(e);
  }
}
