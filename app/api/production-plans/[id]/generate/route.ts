import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { generateWorkOrders } from "@/lib/services/production-plans";

export const dynamic = "force-dynamic";

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const res = await generateWorkOrders(id);
    return NextResponse.json(res);
  } catch (e) {
    return errorResponse(e);
  }
}
