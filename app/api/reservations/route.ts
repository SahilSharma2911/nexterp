import { NextResponse, type NextRequest } from "next/server";
import { parseListParams } from "@/lib/api-list";
import { errorResponse } from "@/lib/api-server";
import { reservationFormSchema } from "@/features/reservations/schema";
import {
  createReservation,
  listReservations,
} from "@/lib/services/reservations";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const data = await listReservations(parseListParams(sp), {
    status: sp.get("status") ?? undefined,
    itemId: sp.get("itemId") ?? undefined,
    warehouseId: sp.get("warehouseId") ?? undefined,
  });
  return NextResponse.json(data);
}

export async function POST(req: NextRequest) {
  try {
    const values = reservationFormSchema.parse(await req.json());
    const row = await createReservation(values);
    return NextResponse.json(row, { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
