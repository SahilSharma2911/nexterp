import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { fulfillReservation } from "@/lib/services/reservations";

export const dynamic = "force-dynamic";

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const row = await fulfillReservation(id);
    return NextResponse.json(row);
  } catch (e) {
    return errorResponse(e);
  }
}
