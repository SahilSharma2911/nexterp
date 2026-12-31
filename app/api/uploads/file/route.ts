import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-server";
import { putFile } from "@/lib/storage";

export const dynamic = "force-dynamic";

const MAX_BYTES = 10 * 1024 * 1024; // 10 MB
// Call recordings run longer than documents.
const MAX_AUDIO_BYTES = 25 * 1024 * 1024; // 25 MB
const AUDIO = [
  "audio/mpeg", "audio/mp3", "audio/mp4", "audio/x-m4a", "audio/m4a", "audio/aac", "audio/wav", "audio/x-wav",
  "audio/ogg", "audio/webm", "audio/amr", "audio/3gpp", "video/3gpp",
];
const ALLOWED = [
  ...AUDIO,
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
];

export async function POST(req: NextRequest) {
  try {
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ message: "No file provided" }, { status: 400 });
    }
    if (file.type && !ALLOWED.includes(file.type)) {
      return NextResponse.json(
        { message: "Allowed: PDF, image, Word or Excel documents, or an audio recording" },
        { status: 400 },
      );
    }
    const audio = AUDIO.includes(file.type);
    if (file.size > (audio ? MAX_AUDIO_BYTES : MAX_BYTES)) {
      return NextResponse.json(
        { message: audio ? "A recording must be 25 MB or smaller" : "File must be 10 MB or smaller" },
        { status: 400 },
      );
    }
    const buf = Buffer.from(await file.arrayBuffer());
    const url = await putFile(buf, file.name || "document");
    return NextResponse.json({ url, fileName: file.name || "document" });
  } catch (e) {
    return errorResponse(e);
  }
}
