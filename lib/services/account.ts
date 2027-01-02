import { prisma } from "@/lib/prisma";
import { hashPassword, verifyPassword } from "@/lib/auth";

// Self-service account data for the logged-in user (any role). Dealers also get
// their dealership summary so the account page can show who they represent.
export type MyAccount = {
  id: string;
  name: string;
  email: string;
  role: string;
  avatarUrl: string | null;
  bannerUrl: string | null;
  emailNotifications: boolean;
  dealer: {
    name: string;
    code: string;
    contactPerson: string | null;
    phone: string | null;
    email: string | null;
    city: string | null;
    state: string | null;
  } | null;
};

export async function getMe(userId: string): Promise<MyAccount | null> {
  const u = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      dealer: {
        select: {
          name: true,
          code: true,
          contactPerson: true,
          phone: true,
          email: true,
          city: true,
          state: true,
        },
      },
    },
  });
  if (!u) return null;
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    avatarUrl: u.avatarUrl ?? null,
    bannerUrl: u.bannerUrl ?? null,
    emailNotifications: u.emailNotifications,
    dealer: u.dealer ?? null,
  };
}

// Self-service toggle for platform emails (approvals / action requests /
// outcomes). The in-app bell is unaffected.
export async function setEmailNotifications(userId: string, on: boolean): Promise<MyAccount> {
  await prisma.user.update({ where: { id: userId }, data: { emailNotifications: on } });
  return (await getMe(userId))!;
}

export async function updateProfile(
  userId: string,
  v: { name: string; avatarUrl: string | null; bannerUrl: string | null },
): Promise<MyAccount> {
  const name = v.name.trim();
  if (!name) throw new Error("Name can't be empty");
  await prisma.user.update({
    where: { id: userId },
    data: { name, avatarUrl: v.avatarUrl, bannerUrl: v.bannerUrl },
  });
  return (await getMe(userId))!;
}

export async function changeMyPassword(
  userId: string,
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  if (newPassword.length < 6) throw new Error("New password must be at least 6 characters");
  const u = await prisma.user.findUnique({ where: { id: userId } });
  if (!u) throw new Error("User not found");
  if (!(await verifyPassword(currentPassword, u.passwordHash))) {
    throw new Error("Current password is incorrect");
  }
  await prisma.user.update({
    where: { id: userId },
    data: { passwordHash: await hashPassword(newPassword) },
  });
}
