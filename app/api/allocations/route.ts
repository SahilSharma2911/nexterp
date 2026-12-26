import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getSession } from "@/lib/auth";
import { sessionCanWrite } from "@/lib/permissions";
import { allocationFormSchema } from "@/features/allocations/schema";
import {
  allocateToDepartment,
  listAllocations,
} from "@/lib/services/allocations";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const session = await getSession();
    return NextResponse.json(await listAllocations(session));
  } catch (e) {
    return errorResponse(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getSession();
    // Allocating stock into a team's store is a stock/admin action — a
    // production team requests materials, it does not allocate them.
    if (!session || !sessionCanWrite(session, "stock"))
      return NextResponse.json(
        { error: "Only Store / Admin can allocate materials — your team can raise a request instead" },
        { status: 403 },
      );
    const values = allocationFormSchema.parse(await req.json());
    const res = await allocateToDepartment(values, session.name);
    return NextResponse.json(res, { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
