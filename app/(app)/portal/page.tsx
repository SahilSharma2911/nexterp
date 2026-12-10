import { getSession } from "@/lib/auth";
import { DealerPortalHome } from "@/modules/portal/dealer-portal-home";
import { PortalNotLinked } from "@/modules/portal/portal-not-linked";

export const metadata = { title: "My Dealership · Seeka Motor" };

export const dynamic = "force-dynamic";

export default async function PortalPage() {
  const session = await getSession();
  // A DEALER login with no dealer attached can't see anything useful — tell them
  // rather than 500. (ADMIN may also open the portal to preview it.)
  if (!session?.dealerId) return <PortalNotLinked />;
  return <DealerPortalHome firstName={session.name?.trim().split(" ")[0] || "there"} />;
}
