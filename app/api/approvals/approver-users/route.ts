import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { listApproverUsers } from "@/lib/services/approvals";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const docType = new URL(req.url).searchParams.get("docType") ?? undefined;
    return NextResponse.json(await listApproverUsers(docType));
  } catch (e) {
    return errorResponse(e);
  }
}
