import { redirect } from "next/navigation";
import { Building2, Crown, UserCog, Warehouse, Users } from "lucide-react";
import { getSession } from "@/lib/auth";
import { getMyDepartment } from "@/lib/services/departments";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ACCESS_ROLE_LABELS } from "@/features/departments/schema";

export const metadata = { title: "My Department · Seeka Motor" };
export const dynamic = "force-dynamic";

function initials(name: string | null | undefined) {
  if (!name) return "—";
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
}

function PersonRow({
  name,
  email,
  tag,
  Icon,
  you,
}: {
  name: string | null;
  email: string | null;
  tag?: string;
  Icon?: typeof Crown;
  you?: boolean;
}) {
  return (
    <div className="flex items-center gap-3 rounded-lg border bg-card p-3">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold">
        {initials(name)}
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 truncate text-sm font-medium">
          {Icon && <Icon className="size-3.5 text-muted-foreground" />}
          {name ?? "—"}
          {you && (
            <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
              You
            </span>
          )}
        </p>
        {email && <p className="truncate text-xs text-muted-foreground">{email}</p>}
      </div>
      {tag && (
        <Badge variant="secondary" className="shrink-0 text-xs">
          {tag}
        </Badge>
      )}
    </div>
  );
}

export default async function MyDepartmentPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  const dept = await getMyDepartment(session.id);

  if (!dept) {
    return (
      <>
        <PageHeader title="My Department" subtitle="Your team and its members" />
        <Card>
          <CardContent className="flex flex-col items-center gap-2 p-12 text-center">
            <span className="flex size-12 items-center justify-center rounded-full bg-muted">
              <Building2 className="size-6 text-muted-foreground" />
            </span>
            <p className="font-medium">You&apos;re not on a team yet</p>
            <p className="max-w-sm text-sm text-muted-foreground">
              You haven&apos;t been assigned to a department. Ask an administrator
              to add you to a team — your access level comes from the team
              you&apos;re on.
            </p>
          </CardContent>
        </Card>
      </>
    );
  }

  const accessLabel = ACCESS_ROLE_LABELS[dept.accessRole] ?? dept.accessRole;
  // Members excluding the ones already shown as manager/coordinator.
  const lead = new Set([dept.managerId, dept.coordinatorId].filter(Boolean));
  const otherMembers = dept.members.filter((m) => !lead.has(m.id));

  return (
    <>
      <PageHeader title="My Department" subtitle="Your team and its members" />

      {/* Banner header — same look as the Production Team page: a banner strip
          (team photo if set, gradient otherwise) with an overlapping avatar. */}
      <div className="overflow-hidden rounded-2xl border bg-card shadow-sm">
        {dept.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={dept.imageUrl} alt="" className="h-28 w-full object-cover" />
        ) : (
          <div className="h-28 bg-gradient-to-br from-sky-100 via-indigo-100 to-violet-100 dark:from-slate-800 dark:via-indigo-950 dark:to-slate-900" />
        )}
        <div className="-mt-10 flex flex-wrap items-end gap-4 px-6 pb-4">
          <div className="flex size-20 shrink-0 items-center justify-center rounded-2xl bg-background text-xl font-bold shadow-md ring-4 ring-background">
            {initials(dept.name)}
          </div>
          <div className="min-w-0 flex-1 pb-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight">{dept.name}</h1>
              <Badge variant="secondary">{accessLabel} access</Badge>
              {dept.disabled && <Badge variant="outline">Disabled</Badge>}
            </div>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <Users className="size-3.5" /> {dept.memberCount}{" "}
                {dept.memberCount === 1 ? "member" : "members"}
              </span>
              {dept.warehouseName && (
                <span className="flex items-center gap-1.5">
                  <Warehouse className="size-3.5" /> {dept.warehouseName}
                </span>
              )}
            </p>
          </div>
        </div>
      </div>

      {/* Who runs it */}
      <Card className="mt-4">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Team leads</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          <PersonRow
            name={dept.managerName}
            email={dept.managerEmail}
            tag="Manager"
            Icon={Crown}
            you={dept.managerId === session.id}
          />
          {dept.coordinatorId ? (
            <PersonRow
              name={dept.coordinatorName}
              email={dept.coordinatorEmail}
              tag="Coordinator"
              Icon={UserCog}
              you={dept.coordinatorId === session.id}
            />
          ) : (
            <div className="flex items-center rounded-lg border border-dashed p-3 text-sm text-muted-foreground">
              No coordinator assigned
            </div>
          )}
        </CardContent>
      </Card>

      {/* Everyone else */}
      <Card className="mt-4">
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-sm">
            <Users className="size-4 text-muted-foreground" /> Members ·{" "}
            {otherMembers.length}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {otherMembers.length === 0 ? (
            <p className="py-4 text-center text-sm text-muted-foreground">
              No other members yet.
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {otherMembers.map((m) => (
                <PersonRow
                  key={m.id}
                  name={m.name}
                  email={m.email}
                  tag={ACCESS_ROLE_LABELS[m.role] ?? m.role}
                  you={m.id === session.id}
                />
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </>
  );
}
