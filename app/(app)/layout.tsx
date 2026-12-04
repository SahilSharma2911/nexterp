import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { AppShell } from "@/components/app-shell";

export default async function AppGroupLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getSession();
  if (!user) redirect("/login");

  // Live re-validation on every page load: if the account was just disabled,
  // deleted, or its role changed, bounce to a cookie-clearing logout so the
  // change takes effect immediately (not only when the 24h session expires).
  const live = await prisma.user.findUnique({
    where: { id: user.id },
    select: { disabled: true, role: true },
  });
  if (!live || live.disabled || live.role !== user.role) {
    redirect("/api/auth/logout");
  }

  return <AppShell user={user}>{children}</AppShell>;
}
