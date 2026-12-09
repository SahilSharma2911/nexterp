import { NextResponse, type NextRequest } from "next/server";
import { bookingFulfilment } from "@/lib/services/crm-fulfilment";
export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };
export async function GET(_req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  const data = await bookingFulfilment(id);
  if (!data) return NextResponse.json({ message: "Booking not found" }, { status: 404 });
  return NextResponse.json(data);
}
