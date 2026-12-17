import { NextResponse, type NextRequest } from "next/server";
import { expireStaleAssignments } from "@/lib/services/crm-leads";
import { escalateOverdueFollowUps, sendTestDriveReminders } from "@/lib/services/crm-escalation";

export const dynamic = "force-dynamic";

// Scheduler hook (call hourly with `Authorization: Bearer <CRON_SECRET>`):
// re-routes leads a dealer didn't accept in time, escalates overdue follow-ups
// and sends customers their test-drive reminders.
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`)
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  const [rerouted, escalated, reminded] = [
    await expireStaleAssignments(),
    await escalateOverdueFollowUps(),
    await sendTestDriveReminders(),
  ];
  return NextResponse.json({ ok: true, rerouted, escalated, reminded });
}
