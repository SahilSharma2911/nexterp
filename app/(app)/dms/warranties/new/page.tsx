import { redirect } from "next/navigation";

// Loose single-coverage entry is retired — every coverage must roll up to a
// registration certificate. Send anyone landing here to the register flow.
export default function NewWarrantyPage() {
  redirect("/dms/warranties/register");
}
