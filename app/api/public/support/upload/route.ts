import { NextResponse, type NextRequest } from "next/server";
import { errorResponse, HttpError } from "@/lib/api-server";
import { putFile } from "@/lib/storage";
import { assertBodySize, assertSameSite } from "@/lib/public-request";

export const dynamic = "force-dynamic";

// Photos / PDFs a customer attaches on the public support form.
const MAX_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED = ["application/pdf", "image/jpeg", "image/png", "image/webp"];

export async function POST(req: NextRequest) {
  try {
    assertBodySize(req, MAX_BYTES + 64_000);
    assertSameSite(req);
    const file = (await req.formData()).get("file");
    if (!(file instanceof File)) throw new HttpError(400, "No file provided");
    if (!ALLOWED.includes(file.type)) throw new HttpError(415, "Attach a photo (JPG, PNG, WebP) or a PDF.");
    if (file.size > MAX_BYTES) throw new HttpError(413, "Each file can be up to 5 MB.");
    const url = await putFile(Buffer.from(await file.arrayBuffer()), file.name || "attachment");
    return NextResponse.json({ url, fileName: file.name || "attachment" });
  } catch (e) {
    return errorResponse(e);
  }
}
