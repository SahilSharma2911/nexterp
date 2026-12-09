import { WarrantyNav } from "@/modules/dms/warranties/warranty-nav";

export default function WarrantyClaimsLayout({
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
