"use client";

import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { api } from "@/lib/axios";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import {
  ROLES,
  AREA_VALUES,
  FEATURES,
  featuresForArea,
  areaHasFeatures,
  type Feature,
} from "@/lib/permissions";
import { ACCESS_ROLE_LABELS } from "@/features/departments/schema";
import type { RoleMatrix, FeatureMatrix, AreaPerm } from "@/lib/services/rbac";

const FEATURE_LABEL = Object.fromEntries(
  FEATURES.map((f) => [f.key, { label: f.label, hint: f.hint }]),
) as Record<Feature, { label: string; hint: string }>;

// Show the access-level label (Management / Oversight / …) so this page speaks
// the same vocabulary as Departments. Falls back to the role's own label.
const accessLabel = (role: string, fallback: string) =>
  ACCESS_ROLE_LABELS[role] ?? fallback;

const AREA_LABELS: Record<string, string> = {
  stock: "Stock",
  manufacturing: "Manufacturing",
  buying: "Buying",
  selling: "Selling",
  accounts: "Finance / Accounts",
  dms: "Dealership",
  crm: "CRM",
  portal: "Dealer Portal",
};

// Editable roles = everything except ADMIN (always full access) and DEALER
// (portal-only, access is hardwired — not a per-module toggle).
const EDITABLE = ROLES.filter((r) => r.value !== "ADMIN" && r.value !== "DEALER");

// The portal area is the dealer portal — not a toggleable internal module.
const MATRIX_AREAS = AREA_VALUES.filter((a) => a !== "portal");

const DEALER = ROLES.find((r) => r.value === "DEALER")!;
// Dealer access is fixed: the portal only, nothing internal. Shown read-only.
const DEALER_AREAS = [...MATRIX_AREAS, "portal"];

export function RoleMatrixEditor() {
  const [matrix, setMatrix] = useState<RoleMatrix | null>(null);
  const [features, setFeatures] = useState<FeatureMatrix | null>(null);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [tab, setTab] = useState("staff");

  useEffect(() => {
    api
      .get<{ matrix: RoleMatrix; features: FeatureMatrix }>("/roles")
      .then((r) => {
        setMatrix(r.data.matrix);
        setFeatures(r.data.features);
      })
      .catch(() => toast.error("Couldn't load the role matrix"));
  }, []);

  function toggle(role: string, area: string, key: keyof AreaPerm) {
    setMatrix((m) => {
      if (!m) return m;
      const cur = m[role][area];
      const next: AreaPerm = { ...cur, [key]: !cur[key] };
      // Write/Approve both imply Nav — you can't act on a module you can't see.
      if (key === "canWrite" && next.canWrite) next.canNav = true;
      if (key === "canApprove" && next.canApprove) next.canNav = true;
      if (key === "canNav" && !next.canNav) {
        next.canWrite = false;
        next.canApprove = false;
      }
      return { ...m, [role]: { ...m[role], [area]: next } };
    });
    setDirty(true);
  }

  function toggleFeature(role: string, feature: Feature) {
    setFeatures((f) => {
      if (!f) return f;
      return { ...f, [role]: { ...f[role], [feature]: !f[role][feature] } };
    });
    setDirty(true);
  }

  async function save() {
    if (!matrix || !features) return;
    setSaving(true);
    const areaUpdates = EDITABLE.flatMap((r) =>
      MATRIX_AREAS.map((a) => ({
        role: r.value,
        area: a,
        canNav: matrix[r.value][a].canNav,
        canWrite: matrix[r.value][a].canWrite,
        canApprove: matrix[r.value][a].canApprove,
      })),
    );
    // Features are stored in the same matrix call, keyed by the feature token.
    const featureUpdates = EDITABLE.flatMap((r) =>
      FEATURES.map((f) => ({
        role: r.value,
        area: f.key,
        canNav: features[r.value][f.key],
        canWrite: false,
        canApprove: false,
      })),
    );
    try {
      const res = await api.put<{ matrix: RoleMatrix; features: FeatureMatrix }>(
        "/roles",
        { updates: [...areaUpdates, ...featureUpdates] },
      );
      setMatrix(res.data.matrix);
      setFeatures(res.data.features);
      setDirty(false);
      toast.success("Role access saved — applies on each user's next sign-in");
    } catch {
      toast.error("Couldn't save");
    } finally {
      setSaving(false);
    }
  }

  if (!matrix || !features) return <Skeleton className="h-64 w-full" />;

  // Live "who can approve each module" — Management always, plus any access
  // level whose Approve box is ticked. Updates as you toggle, before saving.
  const approversByArea = MATRIX_AREAS.map((a) => ({
    area: a,
    levels: [
      "Management",
      ...EDITABLE.filter((r) => matrix[r.value][a].canApprove).map((r) =>
        accessLabel(r.value, r.label),
      ),
    ],
  }));

  return (
    <Tabs value={tab} onValueChange={setTab} className="space-y-4">
      <TabsList>
        <TabsTrigger value="staff">Staff</TabsTrigger>
        <TabsTrigger value="dealer">Dealer / Distributor</TabsTrigger>
      </TabsList>

      <TabsContent value="staff" className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          Toggle each access level&apos;s rights per module. <strong>View</strong>{" "}
          shows the module; <strong>Edit</strong> allows create/cancel;{" "}
          <strong>Approve</strong> allows signing off submitted documents
          (maker-checker). Indented rows are <strong>features</strong> — finer
          View toggles for parts of a module (e.g. show Stock but hide its
          ledger). Management always has full access.
        </p>
        <Button onClick={save} disabled={!dirty || saving}>
          {saving ? "Saving…" : "Save changes"}
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Who can approve</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {approversByArea.map(({ area, levels }) => (
            <div key={area}>
              <p className="text-xs font-medium text-muted-foreground">
                {AREA_LABELS[area]}
              </p>
              <p className="mt-0.5 text-sm">{levels.join(", ")}</p>
            </div>
          ))}
        </CardContent>
      </Card>

      {EDITABLE.map((r) => (
        <Card key={r.value}>
          <CardHeader>
            <CardTitle className="text-sm">
              {accessLabel(r.value, r.label)}{" "}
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
                  <th className="w-24 p-3 text-center font-medium">Approve</th>
                </tr>
              </thead>
              <tbody>
                {MATRIX_AREAS.map((a) => {
                  const areaNav = matrix[r.value][a].canNav;
                  return (
                    <React.Fragment key={a}>
                      <tr className="border-b last:border-0">
                        <td className="p-3 font-medium">{AREA_LABELS[a]}</td>
                        <td className="p-3 text-center">
                          <Checkbox
                            checked={areaNav}
                            onCheckedChange={() => toggle(r.value, a, "canNav")}
                          />
                        </td>
                        <td className="p-3 text-center">
                          <Checkbox
                            checked={matrix[r.value][a].canWrite}
                            onCheckedChange={() => toggle(r.value, a, "canWrite")}
                          />
                        </td>
                        <td className="p-3 text-center">
                          <Checkbox
                            checked={matrix[r.value][a].canApprove}
                            onCheckedChange={() => toggle(r.value, a, "canApprove")}
                          />
                        </td>
                      </tr>
                      {/* Feature sub-rows — refine which screens of the module show.
                          Only meaningful when the module itself is viewable. */}
                      {areaHasFeatures(a) &&
                        featuresForArea(a).map((fk) => (
                          <tr key={fk} className="border-b bg-muted/20 last:border-0">
                            <td className="py-2 pl-8 pr-3">
                              <span className="text-muted-foreground">
                                {FEATURE_LABEL[fk].label}
                              </span>
                              <span className="ml-2 text-xs text-muted-foreground/70">
                                {FEATURE_LABEL[fk].hint}
                              </span>
                            </td>
                            <td className="p-2 text-center">
                              <Checkbox
                                checked={areaNav && features[r.value][fk]}
                                disabled={!areaNav}
                                onCheckedChange={() => toggleFeature(r.value, fk)}
                              />
                            </td>
                            <td className="p-2" />
                            <td className="p-2" />
                          </tr>
                        ))}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </CardContent>
        </Card>
      ))}

      <p className="text-xs text-muted-foreground">
        Changes take effect the next time each affected user signs in.
      </p>
      </TabsContent>

      <TabsContent value="dealer" className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Dealer and distributor logins are external — both use the self-service
        portal and only ever see their own dealership. This access is fixed and
        not configurable (a distributor additionally sees its own dealers via the
        portal).
      </p>
      {/* Dealer Portal — hardwired, read-only. Shown so every role is visible,
          but access isn't editable (dealers only ever see their own portal). */}
      <Card className="border-dashed">
        <CardHeader>
          <CardTitle className="text-sm">
            {DEALER.label}{" "}
            <span className="font-normal text-muted-foreground">— {DEALER.hint}</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-y text-left text-xs text-muted-foreground">
                <th className="p-3 font-medium">Module</th>
                <th className="w-24 p-3 text-center font-medium">View</th>
                <th className="w-24 p-3 text-center font-medium">Edit</th>
                <th className="w-24 p-3 text-center font-medium">Approve</th>
              </tr>
            </thead>
            <tbody>
              {DEALER_AREAS.map((a) => (
                <tr key={a} className="border-b last:border-0">
                  <td className="p-3">{AREA_LABELS[a]}</td>
                  <td className="p-3 text-center">
                    <Checkbox checked={a === "portal"} disabled aria-readonly />
                  </td>
                  <td className="p-3 text-center">
                    <Checkbox checked={false} disabled aria-readonly />
                  </td>
                  <td className="p-3 text-center">
                    <Checkbox checked={false} disabled aria-readonly />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
        <div className="px-3 pb-3 text-xs text-muted-foreground">
          Fixed access — not editable. Dealer logins are confined to their own
          dealership portal.
        </div>
      </Card>
      </TabsContent>
    </Tabs>
  );
}
