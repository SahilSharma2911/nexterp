import { type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { getFile } from "@/lib/storage";

export const dynamic = "force-dynamic";

// Auth-gated download proxy (the middleware already requires a signed-in user
// for /api/*). Streams a stored document back with an attachment disposition,
// so private-bucket files are downloadable from the admin panel without making
// the bucket public. Only keys under the known upload prefixes are allowed.
export async function GET(req: NextRequest) {
  try {
    const key = req.nextUrl.searchParams.get("key") ?? "";
    const name = req.nextUrl.searchParams.get("name") ?? "document";
    if (!/^(documents|uploads)\//.test(key) || key.includes("..")) {
      return new Response("Invalid file key", { status: 400 });
    }
    const { body, contentType } = await getFile(key);
    const safeName = name.replace(/[^\w.\-() ]/g, "_").slice(0, 120) || "document";
    return new Response(new Uint8Array(body), {
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": `attachment; filename="${safeName}"`,
        "Content-Length": String(body.length),
        "Cache-Control": "private, no-store",
      },
    });
  } catch (e) {
    return errorResponse(e);
  }
}
