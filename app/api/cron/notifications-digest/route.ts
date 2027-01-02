import { NextResponse, type NextRequest } from "next/server";
import { sendUnreadDigests } from "@/lib/services/notification-digest";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Scheduler hook (call e.g. once a day with `Authorization: Bearer <CRON_SECRET>`):
// emails every user a round-up of their still-unread notifications, using the
// same per-role visibility as the in-app bell. Honours PLATFORM_EMAILS and each
// user's Account → Notifications toggle, and only sends when email is set up.
async function run(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`)
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  const result = await sendUnreadDigests();
  return NextResponse.json({ ok: true, ...result });
}

export const GET = run;
export const POST = run;
