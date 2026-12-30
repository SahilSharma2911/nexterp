import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySession } from "@/lib/session";
import {
  areaForPath,
  featureForPath,
  sessionCanWrite,
  sessionCanNav,
  sessionCanNavFeature,
  isAdminOnlyPath,
  isApprovalPath,
  isReceiptPath,
  canApprove,
  type Role,
} from "@/lib/permissions";

const MUTATING = new Set(["POST", "PUT", "PATCH", "DELETE"]);

// CRM screens a dealer-portal login may open (its own leads, customers, etc.).
const DEALER_CRM_PAGES = [
  "/crm/leads",
  "/crm/customers",
  "/crm/follow-ups",
  "/crm/test-drives",
  "/crm/bookings",
  "/crm/complaints",
  "/crm/performance", // the dealer's own numbers vs target
  "/crm/dealer-analytics", // the dealership's own analytics
  "/crm/settings", // the dealer's own team logins + email (SMTP)
];

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  const isAuthApi = pathname.startsWith("/api/auth/");
  const isLogin = pathname === "/login";

  // Machine endpoints authenticate themselves (API key / cron secret).
  if (pathname.startsWith("/api/public/") || pathname.startsWith("/api/cron/"))
    return NextResponse.next();
  // Customer-facing support pages (raise / track a ticket) need no login.
  if (pathname === "/support" || pathname.startsWith("/support/")) return NextResponse.next();
  // One-time "set your password" links for invited users.
  if (pathname.startsWith("/invite/")) return NextResponse.next();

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
  // Dealer-portal logins land on /portal, CRM staff (Seeka central / sales
  // managers) on the CRM overview, everyone else on the company home.
  const home = session.role === "DEALER" ? "/portal" : session.role === "CRM" ? "/crm" : "/";

  if (isLogin || (pathname === "/" && home !== "/" && session.role === "CRM")) {
    const url = req.nextUrl.clone();
    url.pathname = home;
    url.search = "";
    return NextResponse.redirect(url);
  }

  // DEALER confinement — an external dealer login may only touch the portal and
  // auth endpoints. Everything else (other modules, admin, the company home) is
  // off-limits by direct URL too. This is the real tenant boundary; portal data
  // is further scoped to session.dealerId server-side.
  if (session.role === "DEALER") {
    const allowed =
      pathname === "/portal" ||
      pathname.startsWith("/portal/") ||
      pathname.startsWith("/api/portal/") ||
      // Dealer CRM workspace — every /api/crm record is scoped to the dealer
      // server-side (lib/crm-scope.ts); network config stays central-only.
      // The CRM overview page itself (not the central-only pages under /crm).
      pathname === "/crm" ||
      DEALER_CRM_PAGES.some((p) => pathname === p || pathname.startsWith(`${p}/`)) ||
      pathname.startsWith("/api/crm/") ||
      // Self-service account page is available to every role, dealers included.
      pathname === "/account" ||
      // Full list behind the header bell (only notifications addressed to them).
      pathname === "/notifications" ||
      pathname.startsWith("/api/me") ||
      // Header bell — the service shows a dealer only notifications addressed to them.
      pathname === "/api/notifications" ||
      pathname.startsWith("/api/notifications/") ||
      pathname === "/api/uploads" ||
      // Booking KYC / insurance / RC documents.
      pathname === "/api/uploads/file" ||
      isAuthApi;
    if (!allowed) {
      if (pathname.startsWith("/api/")) {
        return NextResponse.json({ message: "Not available on the dealer portal." }, { status: 403 });
      }
      const url = req.nextUrl.clone();
      url.pathname = "/portal";
      url.search = "";
      return NextResponse.redirect(url);
    }
    return NextResponse.next();
  }

  // The dealer portal is DEALER-only. Internal roles (incl. ADMIN/VIEWER, who
  // otherwise bypass area checks) must not reach it by direct URL either.
  if (
    pathname === "/portal" ||
    pathname.startsWith("/portal/") ||
    pathname.startsWith("/api/portal/")
  ) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ message: "Dealer portal access only." }, { status: 403 });
    }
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

    // Approval endpoints (approve / reject / authorize dispatch) are reachable
    // by an approver (Director / Finance / Admin) OR a module writer — so the
    // read-only Director can approve/reject AND the maker can retract/reject.
    // The specific route then refines (e.g. only Finance over a PO threshold).
    if (isApi && MUTATING.has(req.method) && isApprovalPath(pathname)) {
      const allowed =
        canApprove(session.role as Role) ||
        (area != null && sessionCanWrite(session, area));
      if (!allowed) {
        return NextResponse.json(
          { message: "You don't have permission to approve or reject this." },
          { status: 403 },
        );
      }
      return NextResponse.next();
    }

    // Goods-inward (Purchase Receipt) is also a warehouse action — allow Stock
    // writers (Store) to record it, in addition to Buying writers.
    const receiptAllowed =
      isReceiptPath(pathname) && sessionCanWrite(session, "stock");

    // Raising a material request is a shop-floor action: a Manufacturing writer
    // (a production team) may CREATE an item request even though the request
    // module lives under "stock". Only the create (POST /api/item-requests) —
    // approving/fulfilling stays with Stock/approvers.
    const raiseRequestAllowed =
      pathname === "/api/item-requests" &&
      req.method === "POST" &&
      sessionCanWrite(session, "manufacturing");

    // Write-gate: block mutations the role isn't allowed to make (API + pages).
    if (
      area &&
      MUTATING.has(req.method) &&
      !sessionCanWrite(session, area) &&
      !receiptAllowed &&
      !raiseRequestAllowed
    ) {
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

    // CRM APIs carry customer personal data — reads need CRM access too.
    if (area === "crm" && isApi && !sessionCanNav(session, "crm")) {
      return NextResponse.json(
        { message: "You don't have access to the CRM." },
        { status: 403 },
      );
    }

    // Read-gate for PAGE navigation: can't browse to a module you can't view,
    // even by direct URL. (Other API GETs stay open so cross-module reference
    // reads — e.g. item options on an invoice form — keep working.)
    if (area && !isApi && !MUTATING.has(req.method) && !sessionCanNav(session, area)) {
      const url = req.nextUrl.clone();
      url.pathname = "/";
      url.search = "";
      return NextResponse.redirect(url);
    }

    // Finer page read-gate: within a module the role CAN view, hide the specific
    // feature-screens it isn't granted (e.g. Production sees Stock but not the
    // ledger / reconciliation). Pages only — API reference GETs stay open, and
    // API writes are already covered by the area write-gate above.
    if (!isApi && !MUTATING.has(req.method)) {
      const feature = featureForPath(pathname);
      if (feature && !sessionCanNavFeature(session, feature)) {
        const url = req.nextUrl.clone();
        url.pathname = "/";
        url.search = "";
        return NextResponse.redirect(url);
      }
    }
  }

  return NextResponse.next();
}

export const config = {
  // Run on everything except Next internals and static files.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.\\w+$).*)"],
};
