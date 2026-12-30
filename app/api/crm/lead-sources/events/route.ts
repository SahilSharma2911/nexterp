import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getCrmScope } from "@/lib/crm-scope";
import { listEvents } from "@/lib/services/meta-leads";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    return NextResponse.json(
      await listEvents(await getCrmScope(), { status: sp.get("status") || undefined, pageId: sp.get("page") || undefined }),
    );
  } catch (e) {
    return errorResponse(e);
  }
}
