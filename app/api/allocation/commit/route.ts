import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-server";
import { getSession } from "@/lib/auth";
import { commitAllocation } from "@/lib/services/allocation";

export const dynamic = "force-dynamic";

const schema = z.object({ warrantyPlanId: z.string().min(1, "Select a warranty plan") });

export async function POST(req: NextRequest) {
  try {
    const { warrantyPlanId } = schema.parse(await req.json());
    const session = await getSession();
    const result = await commitAllocation(warrantyPlanId, session?.name);
    return NextResponse.json(result);
  } catch (e) {
    return errorResponse(e);
  }
}
