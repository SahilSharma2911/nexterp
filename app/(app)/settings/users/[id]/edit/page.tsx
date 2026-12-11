import { redirect } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { UserForm } from "@/features/users/user-form";
import { getUserById } from "@/lib/services/users";

export const metadata = { title: "Edit User · Seeka Motor" };
export const dynamic = "force-dynamic";

export default async function EditUserPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  // Dealer logins are managed on their dealership — send there, not the user form.
  const user = await getUserById(id);
  if (user?.role === "DEALER" && user.dealerId) {
    redirect(`/dms/dealers/${user.dealerId}`);
  }
  return (
    <>
      <PageHeader title="Edit User" subtitle="Update access and role" />
      <UserForm userId={id} />
    </>
  );
}
