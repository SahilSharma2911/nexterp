// Keep only well-formed UUIDs from user-supplied id lists (query strings), so
// a mangled link shows an empty result instead of a database error.
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const isUuid = (v: string | null | undefined): v is string => !!v && UUID_RE.test(v);

export function uuidList(raw: string | null | undefined): string[] {
  return (raw ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(isUuid);
}
