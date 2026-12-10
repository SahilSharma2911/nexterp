// Readable, strong temporary password, e.g. "Seeka-7F3KQ9". No node/bcrypt deps
// so it's safe to import from client components (uses the Web Crypto `crypto`
// global, available in the browser and Node 18+).
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no ambiguous 0/O/1/I

export function generatePassword(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  let s = "";
  for (const b of bytes) s += ALPHABET[b % ALPHABET.length];
  return `Seeka-${s}`;
}
