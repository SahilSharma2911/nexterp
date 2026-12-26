import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { listTeamUsers } from "@/lib/services/approvals";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json(await listTeamUsers());
  } catch (e) {
    return errorResponse(e);
  }
}
