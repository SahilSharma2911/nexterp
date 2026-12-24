import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-server";
import { getSession } from "@/lib/auth";
import { sessionCanWrite } from "@/lib/permissions";
import { returnFromDepartment, listReturns } from "@/lib/services/allocations";

export const dynamic = "force-dynamic";

const schema = z.object({
  departmentId: z.string().min(1),
  destinationWarehouseId: z.string().min(1),
  reason: z.string().min(1),
  remarks: z.string().optional().nullable(),
  lines: z
    .array(z.object({ itemId: z.string().min(1), qty: z.number().positive() }))
    .min(1, "Add at least one item"),
});

export async function GET() {
  try {
    const session = await getSession();
    return NextResponse.json(await listReturns(session));
  } catch (e) {
    return errorResponse(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getSession();
    // A production team may return materials out of its own store.
    if (!session || !sessionCanWrite(session, "manufacturing"))
      return NextResponse.json(
        { error: "You don't have permission to return materials" },
        { status: 403 },
      );
    const values = schema.parse(await req.json());
    const res = await returnFromDepartment(values, session.name);
    return NextResponse.json(res, { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
