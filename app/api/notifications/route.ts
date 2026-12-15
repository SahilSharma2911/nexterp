import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth";
import { listNotifications, unreadCount } from "@/lib/services/notifications";

export const dynamic = "force-dynamic";

// GET /api/notifications?unread=1&limit=50 → { items, unread }
export async function GET(req: NextRequest) {
  const user = await getSession();
  if (!user) return NextResponse.json({ items: [], unread: 0 }, { status: 401 });
  const sp = req.nextUrl.searchParams;
  const unreadOnly = sp.get("unread") === "1";
  const limit = Math.min(Number(sp.get("limit")) || 50, 100);
  const [items, unread] = await Promise.all([
    listNotifications(user, { unreadOnly, limit }),
    unreadCount(user),
  ]);
  return NextResponse.json({ items, unread });
}
