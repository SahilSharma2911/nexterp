import { WarrantyNav } from "@/modules/dms/warranties/warranty-nav";

export default function WarrantiesLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <WarrantyNav />
      {children}
    </>
  );
}
