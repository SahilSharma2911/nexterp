import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getSession } from "@/lib/auth";
import { sessionCanWrite } from "@/lib/permissions";
import { createRequisitionFromWorkOrder } from "@/lib/services/purchase-requisition";

export const dynamic = "force-dynamic";

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const session = await getSession();
    if (!session || !sessionCanWrite(session, "manufacturing"))
      return NextResponse.json(
        { error: "You don't have permission to raise a purchase request" },
        { status: 403 },
      );
    const res = await createRequisitionFromWorkOrder(id, session.name);
    return NextResponse.json(res, { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
