import { AcceptInvite } from "@/modules/account/accept-invite";

export const metadata = { title: "Set your password · Seeka Motor" };

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <AcceptInvite token={token} />;
}
