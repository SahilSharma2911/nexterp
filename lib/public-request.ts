import type { NextRequest } from "next/server";
import { HttpError } from "@/lib/api-server";

// Guards for the browser-facing public endpoints (the hosted /support form).
// They carry no API key, so they only accept requests sent from this site's
// own pages, and reject anything oversized.

/** The request came from a page on this same host (Origin / Referer). */
export function assertSameSite(req: NextRequest) {
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  const from = req.headers.get("origin") ?? req.headers.get("referer");
  let fromHost: string | null = null;
  try {
    fromHost = from ? new URL(from).host : null;
  } catch {
    fromHost = null;
  }
  if (!host || !fromHost || fromHost !== host) throw new HttpError(403, "Please use the support form on our website.");
}

export function assertBodySize(req: NextRequest, max: number) {
  if (Number(req.headers.get("content-length") ?? 0) > max) throw new HttpError(413, "Request is too large.");
}

/** A file URL produced by our own upload endpoint (lib/storage putFile), not an arbitrary link. */
export function isOwnUpload(url: string) {
  return /\/documents\/\d{4}\/[0-9a-f-]{36}\.[a-z0-9]{1,8}$/i.test(url);
}
