import { NextResponse, type NextRequest } from "next/server";
import { parseListParams } from "@/lib/api-list";
import { errorResponse } from "@/lib/api-server";
import { runEligibilitySchema } from "@/modules/dms/eligibility/schema";
import {
  listEligibilityChecks,
  runAndSaveEligibility,
} from "@/lib/services/eligibility-checks";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const data = await listEligibilityChecks(
    parseListParams(req.nextUrl.searchParams),
  );
  return NextResponse.json(data);
}

export async function POST(req: NextRequest) {
  try {
    const values = runEligibilitySchema.parse(await req.json());
    const result = await runAndSaveEligibility(values);
    return NextResponse.json(result, { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
