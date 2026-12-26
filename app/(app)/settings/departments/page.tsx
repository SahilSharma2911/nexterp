import Link from "next/link";
import { Plus } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { DepartmentsList } from "@/features/departments/departments-list";

export const metadata = { title: "Departments · Seeka Motor" };
export const dynamic = "force-dynamic";

export default function DepartmentsPage() {
  return (
    <>
      <PageHeader
        title="Departments"
        subtitle="Teams with a manager and members — e.g. production lines"
        actions={
          <Button asChild size="sm">
            <Link href="/settings/departments/new">
              <Plus className="size-4" />
              New Department
            </Link>
          </Button>
        }
      />
      <DepartmentsList />
    </>
  );
}
