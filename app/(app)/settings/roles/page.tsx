import { PageHeader } from "@/components/page-header";
import { RoleMatrixEditor } from "@/features/roles/role-matrix";

export const metadata = { title: "Role Access · Seeka Motor" };
export const dynamic = "force-dynamic";

export default function RolesPage() {
  return (
    <>
      <PageHeader
        title="Role Access"
        subtitle="Control what each role can see and edit across the platform"
      />
      <RoleMatrixEditor />
    </>
  );
}
