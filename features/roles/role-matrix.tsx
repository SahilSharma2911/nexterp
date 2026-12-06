"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api } from "@/lib/axios";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ROLES, AREA_VALUES } from "@/lib/permissions";
import type { RoleMatrix, AreaPerm } from "@/lib/services/rbac";

const AREA_LABELS: Record<string, string> = {
  stock: "Stock",
  manufacturing: "Manufacturing",
  buying: "Buying",
  selling: "Selling",
  accounts: "Finance / Accounts",
  dms: "Dealership",
};

// Editable roles = everything except ADMIN (always full access).
const EDITABLE = ROLES.filter((r) => r.value !== "ADMIN");

export function RoleMatrixEditor() {
  const [matrix, setMatrix] = useState<RoleMatrix | null>(null);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    api
      .get<{ matrix: RoleMatrix }>("/roles")
      .then((r) => setMatrix(r.data.matrix))
      .catch(() => toast.error("Couldn't load the role matrix"));
  }, []);

  function toggle(role: string, area: string, key: keyof AreaPerm) {
    setMatrix((m) => {
      if (!m) return m;
      const cur = m[role][area];
      const next: AreaPerm = { ...cur, [key]: !cur[key] };
      // Write implies Nav — you can't edit a module you can't see.
      if (key === "canWrite" && next.canWrite) next.canNav = true;
      if (key === "canNav" && !next.canNav) next.canWrite = false;
      return { ...m, [role]: { ...m[role], [area]: next } };
    });
    setDirty(true);
  }

  async function save() {
    if (!matrix) return;
    setSaving(true);
    const updates = EDITABLE.flatMap((r) =>
      AREA_VALUES.map((a) => ({
        role: r.value,
        area: a,
        canNav: matrix[r.value][a].canNav,
        canWrite: matrix[r.value][a].canWrite,
      })),
    );
    try {
      const res = await api.put<{ matrix: RoleMatrix }>("/roles", { updates });
      setMatrix(res.data.matrix);
      setDirty(false);
      toast.success("Role access saved — applies on each user's next sign-in");
    } catch {
      toast.error("Couldn't save");
    } finally {
      setSaving(false);
    }
  }

  if (!matrix) return <Skeleton className="h-64 w-full" />;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          Toggle each role&apos;s access per module. <strong>View</strong> shows the
          module; <strong>Edit</strong> allows create/approve/cancel. Admin always
          has full access.
        </p>
        <Button onClick={save} disabled={!dirty || saving}>
          {saving ? "Saving…" : "Save changes"}
        </Button>
      </div>

      {EDITABLE.map((r) => (
        <Card key={r.value}>
          <CardHeader>
            <CardTitle className="text-sm">
              {r.label}{" "}
              <span className="font-normal text-muted-foreground">— {r.hint}</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-y text-left text-xs text-muted-foreground">
                  <th className="p-3 font-medium">Module</th>
                  <th className="w-24 p-3 text-center font-medium">View</th>
                  <th className="w-24 p-3 text-center font-medium">Edit</th>
                </tr>
              </thead>
              <tbody>
                {AREA_VALUES.map((a) => (
                  <tr key={a} className="border-b last:border-0">
                    <td className="p-3">{AREA_LABELS[a]}</td>
                    <td className="p-3 text-center">
                      <Checkbox
                        checked={matrix[r.value][a].canNav}
                        onCheckedChange={() => toggle(r.value, a, "canNav")}
                      />
                    </td>
                    <td className="p-3 text-center">
                      <Checkbox
                        checked={matrix[r.value][a].canWrite}
                        onCheckedChange={() => toggle(r.value, a, "canWrite")}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      ))}

      <p className="text-xs text-muted-foreground">
        Changes take effect the next time each affected user signs in.
      </p>
    </div>
  );
}
