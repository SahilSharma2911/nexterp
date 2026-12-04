import type { Role } from "@/lib/permissions";

// Field-level masking for financial PII (PRD §6). Bank account number, IFSC and
// PAN are only shown in full to finance (ACCOUNTS) and ADMIN; everyone else sees
// a masked tail. Masking happens at the API boundary — the services still carry
// the real values so finance callers and writes are unaffected.

export const MASK_CHAR = "•";

export function canSeeFinancialPii(role: Role | null | undefined): boolean {
  return role === "ADMIN" || role === "ACCOUNTS";
}

// A value the client got back masked. Used to avoid writing a masked tail back
// over the real stored value when a non-finance user edits + saves a record.
export function isMasked(v: string | null | undefined): boolean {
  return !!v && v.includes(MASK_CHAR);
}

// Keep the last `keep` characters, mask the rest. "SBIN0001234" → "•••••••1234".
export function maskTail(
  v: string | null | undefined,
  keep = 4,
): string | null {
  if (!v) return null;
  const s = v.trim();
  if (s.length <= keep) return "•".repeat(s.length);
  return "•".repeat(s.length - keep) + s.slice(-keep);
}

export function maskSupplierPii<
  T extends {
    bankAccountNo?: string | null;
    ifsc?: string | null;
    pan?: string | null;
  },
>(detail: T, reveal: boolean): T {
  if (reveal) return detail;
  return {
    ...detail,
    bankAccountNo: maskTail(detail.bankAccountNo),
    ifsc: maskTail(detail.ifsc),
    pan: maskTail(detail.pan),
  };
}

export function maskCustomerPii<T extends { pan?: string | null }>(
  detail: T,
  reveal: boolean,
): T {
  if (reveal) return detail;
  return { ...detail, pan: maskTail(detail.pan) };
}
