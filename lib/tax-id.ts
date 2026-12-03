// Indian GSTIN / PAN format validation (PRD §6.5). Validate only when provided —
// not every party is registered.

export const PAN_RE = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
// 2-digit state + PAN (10) + entity digit + Z + checksum
export const GSTIN_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][0-9A-Z]Z[0-9A-Z]$/;

export const isPan = (s: string) => PAN_RE.test(s.trim().toUpperCase());
export const isGstin = (s: string) => GSTIN_RE.test(s.trim().toUpperCase());
