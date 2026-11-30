import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { releaseWorkOrder } from "@/lib/services/work-order";

export const dynamic = "force-dynamic";

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const res = await releaseWorkOrder(id);
    return NextResponse.json(res);
  } catch (e) {
    return errorResponse(e);
  }
}
