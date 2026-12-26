import { PageHeader } from "@/components/page-header";
import { DepartmentForm } from "@/features/departments/department-form";

export const metadata = { title: "New Department · Seeka Motor" };

export default function NewDepartmentPage() {
  return (
    <>
      <PageHeader title="New Department" subtitle="Create a team and assign its people" />
      <DepartmentForm />
    </>
  );
}
