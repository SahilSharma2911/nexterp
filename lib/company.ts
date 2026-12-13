// Your company's details, printed on outgoing documents (Purchase Orders,
// Requisitions, GRNs, Sales Orders, Delivery Challans).
//
// These render inside client components, so configure them with
// NEXT_PUBLIC_COMPANY_* environment variables (set in .env, then rebuild —
// a normal deploy rebuilds). Address lines are "|"-separated. The fallbacks
// keep documents rendering until the real registered details are provided.
//
//   NEXT_PUBLIC_COMPANY_NAME="Seeka Motors Pvt Ltd"
//   NEXT_PUBLIC_COMPANY_ADDRESS="12 EV Road|Pune, Maharashtra|PIN 411001"
//   NEXT_PUBLIC_COMPANY_PHONE="+91 98765 43210"
//   NEXT_PUBLIC_COMPANY_EMAIL="purchase@seekamotors.com"
//   NEXT_PUBLIC_COMPANY_WEBSITE="seekamotors.com"
//   NEXT_PUBLIC_COMPANY_GSTIN="27ABCDE1234F1Z5"
const e = process.env;
const addr = (e.NEXT_PUBLIC_COMPANY_ADDRESS ?? "")
  .split("|")
  .map((s) => s.trim())
  .filter(Boolean);

export const COMPANY = {
  name: e.NEXT_PUBLIC_COMPANY_NAME || "Seeka Motor",
  addressLines: addr.length
    ? addr
    : ["Company address line 1", "City, State", "PIN 000000"],
  phone: e.NEXT_PUBLIC_COMPANY_PHONE || "+91 00000 00000",
  email: e.NEXT_PUBLIC_COMPANY_EMAIL || "purchase@seekamotors.com",
  website: e.NEXT_PUBLIC_COMPANY_WEBSITE || "seekamotors.com",
  gstin: e.NEXT_PUBLIC_COMPANY_GSTIN || "",
};
