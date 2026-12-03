import { NextResponse, type NextRequest } from "next/server";
import { listAuditLog } from "@/lib/services/audit-log";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const rows = await listAuditLog({
    entity: sp.get("entity") ?? undefined,
    entityId: sp.get("entityId") ?? undefined,
    action: sp.get("action") ?? undefined,
    limit: sp.get("limit") ? Number(sp.get("limit")) : undefined,
  });
  return NextResponse.json({ rows });
}
