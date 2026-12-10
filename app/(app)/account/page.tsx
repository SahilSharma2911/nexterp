import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { getMe } from "@/lib/services/account";
import { PageHeader } from "@/components/page-header";
import { AccountView } from "@/modules/account/account-view";

export const metadata = { title: "My Account · Seeka Motor" };
export const dynamic = "force-dynamic";

export default async function AccountPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  const me = await getMe(session.id);
  if (!me) redirect("/login");

  return (
    <>
      <PageHeader title="My Account" subtitle="Your profile and password" />
      <AccountView me={me} />
    </>
  );
}
