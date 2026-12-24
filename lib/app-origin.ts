import type { NextRequest } from "next/server";

/** Public base URL for links in emails: APP_URL if set, else the request's own origin. */
export function appOrigin(req: NextRequest): string {
  const env = process.env.APP_URL?.trim();
  if (env) return env.replace(/\/$/, "");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? req.nextUrl.host;
  const proto = req.headers.get("x-forwarded-proto") ?? req.nextUrl.protocol.replace(":", "");
  return `${proto}://${host}`;
}
