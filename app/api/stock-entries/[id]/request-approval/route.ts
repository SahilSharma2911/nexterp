import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getSession } from "@/lib/auth";
import { requestStockEntryApproval } from "@/lib/services/stock-entry";

export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const body = await req.json().catch(() => ({}));
    const session = await getSession();
    await requestStockEntryApproval(id, {
      assigneeUserId:
        typeof body?.assigneeUserId === "string" ? body.assigneeUserId : null,
      requestedById: session?.id ?? null,
      requestedByName: session?.name ?? null,
    });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
