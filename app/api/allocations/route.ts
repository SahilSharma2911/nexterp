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
    if (!session || !sessionCanWrite(session, "manufacturing"))
      return NextResponse.json(
        { error: "You don't have permission to allocate materials" },
        { status: 403 },
      );
    const values = allocationFormSchema.parse(await req.json());
    const res = await allocateToDepartment(values, session.name);
    return NextResponse.json(res, { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
