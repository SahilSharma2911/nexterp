import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getRoleMatrix, getFeatureMatrix, saveRoleMatrix } from "@/lib/services/rbac";
import { recordAudit } from "@/lib/services/audit-log";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

// Admin-only (enforced in the proxy via isAdminOnlyPath).
export async function GET() {
  try {
    const [matrix, features] = await Promise.all([
      getRoleMatrix(true),
      getFeatureMatrix(true),
    ]);
    return NextResponse.json({ matrix, features });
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
    const session = await getSession();
    await recordAudit(prisma, {
      entity: "RoleAccess",
      entityId: "matrix",
      entityLabel: "Role access matrix",
      action: "UPDATED",
      actor: session?.email,
      detail: { changes: body.updates.length },
    });
    const [matrix, features] = await Promise.all([
      getRoleMatrix(true),
      getFeatureMatrix(true),
    ]);
    return NextResponse.json({ matrix, features });
  } catch (e) {
    return errorResponse(e);
  }
}
