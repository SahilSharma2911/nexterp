import { z } from "zod";

// Shared zod field validators for common master-data inputs. Each allows an
// empty value (fields are optional) but rejects a malformed non-empty value,
// so forms surface a clear inline error instead of saving bad data.

const digits = (v: string) => v.replace(/\D/g, "");

// 10-digit phone (India). Accepts spaces/dashes and an optional +91 / 91 / 0
// prefix, but the core must be exactly 10 digits.
// Each is .optional() (string | undefined) — the "" default used by the forms
// passes the refine (empty is allowed); undefined is accepted too. The refine
// only rejects a malformed non-empty value.
export const phoneField = z
  .string()
  .trim()
  .refine((v) => {
    if (!v) return true;
    const d = digits(v);
    const core =
      d.startsWith("91") && d.length === 12
        ? d.slice(2)
        : d.startsWith("0") && d.length === 11
          ? d.slice(1)
          : d;
    return /^\d{10}$/.test(core);
  }, "Enter a valid 10-digit phone number")
  .optional();

export const emailField = z
  .string()
  .trim()
  .refine(
    (v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v),
    "Enter a valid email address",
  )
  .optional();

// 6-digit Indian PIN code.
export const pincodeField = z
  .string()
  .trim()
  .refine((v) => !v || /^\d{6}$/.test(v), "Enter a valid 6-digit PIN code")
  .optional();
