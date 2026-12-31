import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-server";
import { getSession } from "@/lib/auth";
import { sessionCanWrite } from "@/lib/permissions";
import { bulkCreateVehicles, nextAllocationBatch } from "@/lib/services/vehicles";
import { allocateVehicle } from "@/lib/services/vehicle-lifecycle";

export const dynamic = "force-dynamic";

const bulkSchema = z.object({
  lines: z
    .array(
      z.object({
        itemId: z.string().trim().min(1, "Pick a model"),
        qty: z.coerce.number().int().positive("Quantity must be at least 1"),
        color: z.string().trim().optional().nullable(),
        // Per-line warranty plan — each model can carry a different one.
        warrantyPlanId: z.string().trim().optional().nullable(),
      }),
    )
    .min(1, "Add at least one model"),
  // Optional: allocate every created unit to this dealer / distributor at once.
  dealerId: z.string().trim().optional().nullable(),
});

export async function POST(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session || !sessionCanWrite(session, "dms"))
      return NextResponse.json({ message: "Not allowed" }, { status: 403 });

    const { lines, dealerId } = bulkSchema.parse(await req.json());
    // Plans are per line (carried on `lines`).
    const { created, units } = await bulkCreateVehicles({ lines }, session.name);

    // Optionally allocate the fresh units to a dealer/distributor in one step.
    // The plan is already attached above, so allocate without re-passing it.
    let allocated = 0;
    let batch: string | null = null;
    if (dealerId) {
      // One consignment reference for the whole batch, so they can be dispatched
      // together later.
      batch = await nextAllocationBatch();
      for (const u of units) {
        await allocateVehicle(u.id, { dealerId, allocationBatch: batch }, session.name);
        allocated++;
      }
    }

    return NextResponse.json({ created, allocated, batch, vins: units.map((u) => u.vin) });
  } catch (e) {
    return errorResponse(e);
  }
}
