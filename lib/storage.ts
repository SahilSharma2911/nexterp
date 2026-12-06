import { randomUUID } from "node:crypto";
import { mkdir, writeFile, readFile } from "node:fs/promises";
import path from "node:path";
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
} from "@aws-sdk/client-s3";

// Pluggable image storage. Uses AWS S3 when configured (production); otherwise
// falls back to writing under public/uploads so `next dev` works with no AWS
// setup. Note: the local driver is dev-only — serverless hosts (Vercel) have a
// read-only filesystem, so a real deployment must set the S3 env vars.

const BUCKET = process.env.AWS_S3_BUCKET;
const REGION = process.env.AWS_REGION;
// S3 turns on as soon as a bucket + region are set. Credentials are resolved by
// the AWS SDK's default provider chain — either AWS_ACCESS_KEY_ID/SECRET from the
// env, or (preferred, in production) the IAM role attached to the EC2 instance.
const s3Configured = !!(BUCKET && REGION);

export const storageDriver = s3Configured ? "s3" : "local";

let _s3: S3Client | null = null;
function s3() {
  // No explicit credentials: the SDK picks them up from env keys or the EC2
  // instance role automatically.
  if (!_s3) _s3 = new S3Client({ region: REGION });
  return _s3;
}

const EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
};

export function extFor(contentType: string) {
  return EXT[contentType] ?? "bin";
}

export async function putImage(
  buf: Buffer,
  contentType: string,
): Promise<string> {
  const key = `uploads/${new Date().getFullYear()}/${randomUUID()}.${extFor(contentType)}`;

  if (s3Configured) {
    await s3().send(
      new PutObjectCommand({
        Bucket: BUCKET,
        Key: key,
        Body: buf,
        ContentType: contentType,
      }),
    );
    const base =
      process.env.AWS_S3_PUBLIC_URL?.replace(/\/$/, "") ??
      `https://${BUCKET}.s3.${REGION}.amazonaws.com`;
    return `${base}/${key}`;
  }

  // Local dev fallback → public/uploads/...
  const abs = path.join(process.cwd(), "public", key);
  await mkdir(path.dirname(abs), { recursive: true });
  await writeFile(abs, buf);
  return `/${key}`;
}

// Store an arbitrary document (PDF, image, etc.). Keeps the original filename's
// extension so the stored link downloads with the right type.
export async function putFile(buf: Buffer, fileName: string): Promise<string> {
  const safeExt = (fileName.split(".").pop() || "bin")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .slice(0, 8);
  const key = `documents/${new Date().getFullYear()}/${randomUUID()}.${safeExt}`;

  if (s3Configured) {
    await s3().send(
      new PutObjectCommand({ Bucket: BUCKET, Key: key, Body: buf }),
    );
    const base =
      process.env.AWS_S3_PUBLIC_URL?.replace(/\/$/, "") ??
      `https://${BUCKET}.s3.${REGION}.amazonaws.com`;
    return `${base}/${key}`;
  }

  const abs = path.join(process.cwd(), "public", key);
  await mkdir(path.dirname(abs), { recursive: true });
  await writeFile(abs, buf);
  return `/${key}`;
}

const CONTENT_TYPE: Record<string, string> = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};

// Read a stored object back (for an auth-gated download proxy). Works for both
// the S3 driver and the local dev filesystem, so a private bucket doesn't need
// public read. `key` is the storage key, e.g. "documents/2026/uuid.pdf".
export async function getFile(
  key: string,
): Promise<{ body: Buffer; contentType: string }> {
  const ext = (key.split(".").pop() || "").toLowerCase();
  const contentType = CONTENT_TYPE[ext] ?? "application/octet-stream";

  if (s3Configured) {
    const res = await s3().send(
      new GetObjectCommand({ Bucket: BUCKET, Key: key }),
    );
    const bytes = await res.Body!.transformToByteArray();
    return {
      body: Buffer.from(bytes),
      contentType: res.ContentType ?? contentType,
    };
  }

  const abs = path.join(process.cwd(), "public", key);
  return { body: await readFile(abs), contentType };
}
