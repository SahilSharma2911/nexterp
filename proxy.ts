import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySession } from "@/lib/session";
import {
  areaForPath,
  sessionCanWrite,
  sessionCanNav,
  isAdminOnlyPath,
} from "@/lib/permissions";

const MUTATING = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  const isAuthApi = pathname.startsWith("/api/auth/");
  const isLogin = pathname === "/login";

  const token = req.cookies.get(SESSION_COOKIE)?.value;
  const session = token ? await verifySession(token) : null;

  // --- not logged in ---
  if (!session) {
    if (isLogin || isAuthApi) return NextResponse.next();
    if (pathname.startsWith("/api/")) {
      return NextResponse.json(
        { message: "Please sign in." },
        { status: 401 },
      );
    }
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.search = `?next=${encodeURIComponent(pathname)}`;
    return NextResponse.redirect(url);
  }

  // --- logged in ---
  if (isLogin) {
    const url = req.nextUrl.clone();
    url.pathname = "/";
    url.search = "";
    return NextResponse.redirect(url);
  }

  // Admin-only sections (user management): fully gated, read and write.
  if (isAdminOnlyPath(pathname) && session.role !== "ADMIN") {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json(
        { message: "Admins only." },
        { status: 403 },
      );
    }
    const url = req.nextUrl.clone();
    url.pathname = "/";
    url.search = "";
    return NextResponse.redirect(url);
  }

  if (!isAuthApi) {
    const area = areaForPath(pathname);
    const isApi = pathname.startsWith("/api/");

    // Write-gate: block mutations the role isn't allowed to make (API + pages).
    if (area && MUTATING.has(req.method) && !sessionCanWrite(session, area)) {
      if (isApi) {
        return NextResponse.json(
          { message: "You don't have permission to change this." },
          { status: 403 },
        );
      }
      const url = req.nextUrl.clone();
      url.pathname = "/";
      url.search = "";
      return NextResponse.redirect(url);
    }

    // Read-gate for PAGE navigation: can't browse to a module you can't view,
    // even by direct URL. (API GETs stay open so cross-module reference reads —
    // e.g. item options on an invoice form — keep working.)
    if (area && !isApi && !MUTATING.has(req.method) && !sessionCanNav(session, area)) {
      const url = req.nextUrl.clone();
      url.pathname = "/";
      url.search = "";
      return NextResponse.redirect(url);
    }
  }

  return NextResponse.next();
}

export const config = {
  // Run on everything except Next internals and static files.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.\\w+$).*)"],
};
