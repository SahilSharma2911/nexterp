import { NextResponse, type NextRequest } from "next/server";
import { listOutbox, outboxStats } from "@/lib/services/outbox";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const [events, stats] = await Promise.all([
    listOutbox({
      status: sp.get("status") ?? undefined,
      eventType: sp.get("eventType") ?? undefined,
    }),
    outboxStats(),
  ]);
  return NextResponse.json({ events, stats });
}
