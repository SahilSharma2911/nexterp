import { PageHeader } from "@/components/page-header";
import { DepartmentForm } from "@/features/departments/department-form";

export const metadata = { title: "Edit Department · Seeka Motor" };

export default async function EditDepartmentPage(props: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await props.params;
  return (
    <>
      <PageHeader title="Edit Department" subtitle="Update the team, manager and members" />
      <DepartmentForm departmentId={id} />
    </>
  );
}
