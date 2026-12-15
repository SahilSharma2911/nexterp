import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth";
import { markRead, unreadCount } from "@/lib/services/notifications";

export const dynamic = "force-dynamic";

// POST /api/notifications/read  body: { ids?: string[] }  (omit ids = mark all)
export async function POST(req: NextRequest) {
  const user = await getSession();
  if (!user) return NextResponse.json({ unread: 0 }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const ids = Array.isArray(body?.ids) ? (body.ids as string[]) : undefined;
  await markRead(user, ids);
  return NextResponse.json({ unread: await unreadCount(user) });
}
