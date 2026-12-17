import { NextResponse, type NextRequest } from "next/server";
import { expireStaleAssignments } from "@/lib/services/crm-leads";

export const dynamic = "force-dynamic";

// Scheduler hook: re-route leads a dealer didn't accept within the SLA.
// Call with `Authorization: Bearer <CRON_SECRET>` (e.g. hourly).
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`)
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  const n = await expireStaleAssignments();
  return NextResponse.json({ ok: true, rerouted: n });
}
