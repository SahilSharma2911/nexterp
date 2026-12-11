import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { hashPassword, generateTempPassword } from "@/lib/auth";
import type { Role } from "@/lib/permissions";
import type { ListParams, ListResponse } from "@/lib/api-list";
import type {
  UserCreateValues,
  UserCreated,
  UserRow,
  UserUpdateValues,
} from "@/features/users/schema";

const WITH_DEALER = { dealer: { select: { name: true } } } as const;
type Row = Prisma.UserGetPayload<{ include: typeof WITH_DEALER }>;

function toRow(r: Row): UserRow {
  return {
    id: r.id,
    name: r.name,
    email: r.email,
    role: r.role,
    disabled: r.disabled,
    dealerId: r.dealerId ?? null,
    dealerName: r.dealer?.name ?? null,
    avatarUrl: r.avatarUrl ?? null,
    bannerUrl: r.bannerUrl ?? null,
    hasLogin: true,
    createdAt: r.createdAt.toISOString(),
  };
}

// DEALER logins must be tied to exactly one dealer; every other role is never
// dealer-scoped (so switching a user away from DEALER clears the link).
function resolveDealerId(role: Role, dealerId?: string): string | null {
  if (role === "DEALER") {
    if (!dealerId) throw new Error("Pick a dealer for a Dealer Portal login");
    return dealerId;
  }
  return null;
}

export async function listUsers(
  p: ListParams,
): Promise<ListResponse<UserRow>> {
  // Shows ALL end users — staff AND dealer-portal logins — PLUS every dealership
  // that has no login yet (mapped as a "Dealer Portal · No login" row that links
  // to its dealership). A dealer is a user, logged-in or not. Combined in memory
  // then paginated (the roster is small).
  const q = p.search?.trim().toLowerCase();
  const matchesSearch = (name: string, email: string) =>
    !q || name.toLowerCase().includes(q) || email.toLowerCase().includes(q);

  const [users, dealersNoLogin] = await Promise.all([
    prisma.user.findMany({ include: WITH_DEALER }),
    prisma.dealer.findMany({
      where: { users: { none: {} } },
      select: { id: true, name: true, logoUrl: true, disabled: true, createdAt: true },
    }),
  ]);

  const userRows: UserRow[] = users.filter((u) => matchesSearch(u.name, u.email)).map(toRow);
  const dealerRows: UserRow[] = dealersNoLogin
    .filter((d) => matchesSearch(d.name, ""))
    .map((d) => ({
      id: `dealer:${d.id}`,
      name: d.name,
      email: "",
      role: "DEALER" as Role,
      disabled: d.disabled,
      dealerId: d.id,
      dealerName: d.name,
      avatarUrl: d.logoUrl ?? null,
      bannerUrl: null,
      hasLogin: false,
      createdAt: d.createdAt.toISOString(),
    }));

  const all = [...userRows, ...dealerRows].sort(
    (a, b) => b.createdAt.localeCompare(a.createdAt),
  );
  const total = all.length;
  const start = (p.page - 1) * p.limit;
  return { rows: all.slice(start, start + p.limit), total, page: p.page, limit: p.limit };
}

export async function getUserById(id: string): Promise<UserRow | null> {
  const r = await prisma.user.findUnique({ where: { id }, include: WITH_DEALER });
  return r ? toRow(r) : null;
}

export async function createUser(v: UserCreateValues): Promise<UserCreated> {
  const email = v.email.trim().toLowerCase();
  const dupe = await prisma.user.findUnique({ where: { email } });
  if (dupe) throw new Error(`A user with email ${email} already exists`);
  // Blank password → generate a temporary one and hand it back once.
  const generated = v.password ? null : generateTempPassword();
  const password = v.password || generated!;
  const r = await prisma.user.create({
    data: {
      name: v.name.trim(),
      email,
      role: v.role,
      disabled: v.disabled,
      dealerId: resolveDealerId(v.role, v.dealerId || undefined),
      passwordHash: await hashPassword(password),
    },
    include: WITH_DEALER,
  });
  return { ...toRow(r), tempPassword: generated ?? undefined };
}

export async function updateUser(
  id: string,
  v: UserUpdateValues,
): Promise<UserRow> {
  const existing = await prisma.user.findUnique({ where: { id } });
  if (!existing) throw new Error("User not found");

  const email = v.email.trim().toLowerCase();
  if (email !== existing.email) {
    const dupe = await prisma.user.findUnique({ where: { email } });
    if (dupe) throw new Error(`A user with email ${email} already exists`);
  }

  const data: Prisma.UserUpdateInput = {
    name: v.name.trim(),
    email,
    role: v.role,
    disabled: v.disabled,
    dealer:
      v.role === "DEALER"
        ? { connect: { id: resolveDealerId(v.role, v.dealerId || undefined)! } }
        : { disconnect: true },
  };
  if (v.password) data.passwordHash = await hashPassword(v.password);

  const r = await prisma.user.update({ where: { id }, data, include: WITH_DEALER });
  return toRow(r);
}

export async function deleteUser(id: string): Promise<void> {
  await prisma.user.delete({ where: { id } });
}
