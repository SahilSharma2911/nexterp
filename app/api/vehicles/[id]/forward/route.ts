import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-server";
import { getSession } from "@/lib/auth";
import { forwardVehicleToDealer } from "@/lib/services/vehicle-lifecycle";

export const dynamic = "force-dynamic";

const schema = z.object({
  dealerId: z.string().min(1, "Pick a dealer"),
  note: z.string().trim().optional(),
});

// Distributor forwards an at-distributor unit on to one of its own dealers.
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const values = schema.parse(await req.json());
    const session = await getSession();
    await forwardVehicleToDealer(id, values, session?.name);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
