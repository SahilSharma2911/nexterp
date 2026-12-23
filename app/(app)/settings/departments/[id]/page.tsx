import { DepartmentDetail } from "@/features/departments/department-detail";

export const metadata = { title: "Department · Seeka Motor" };

export default async function DepartmentDetailPage(props: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await props.params;
  return <DepartmentDetail departmentId={id} />;
}
