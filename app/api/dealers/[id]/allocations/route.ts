import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { listDealerAllocations } from "@/lib/services/dealer-stock";

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    return NextResponse.json(await listDealerAllocations(id));
  } catch (e) {
    return errorResponse(e);
  }
}
