import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

// Encrypts small secrets at rest (e.g. SMTP passwords) with AES-256-GCM. The
// key is derived from AUTH_SECRET, so rotating that secret means re-entering
// saved SMTP passwords. Format: v1:<iv>:<tag>:<ciphertext> (base64url).

function key(): Buffer {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 16) throw new Error("AUTH_SECRET must be set to store encrypted settings.");
  return createHash("sha256").update(`${secret}:secret-box:v1`).digest();
}

export function seal(plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const enc = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return ["v1", iv.toString("base64url"), c.getAuthTag().toString("base64url"), enc.toString("base64url")].join(":");
}

export function open(sealed: string): string {
  const [v, iv, tag, enc] = sealed.split(":");
  if (v !== "v1" || !iv || !tag || !enc) throw new Error("Unreadable secret");
  const d = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64url"));
  d.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([d.update(Buffer.from(enc, "base64url")), d.final()]).toString("utf8");
}
