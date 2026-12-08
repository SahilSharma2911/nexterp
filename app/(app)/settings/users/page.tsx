import Link from "next/link";
import { Plus } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { UsersTable } from "@/features/users/users-table";

export const metadata = { title: "Users · Seeka Motor" };

export const dynamic = "force-dynamic";

export default function UsersPage() {
  return (
    <>
      <PageHeader
        title="Users"
        subtitle="Manage who can sign in and what they can do"
        actions={
          <Button asChild size="sm">
            <Link href="/settings/users/new">
              <Plus className="size-4" />
              New User
            </Link>
          </Button>
        }
      />
      <UsersTable />
    </>
  );
}
