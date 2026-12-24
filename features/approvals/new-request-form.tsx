"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Combobox } from "@/components/ui/combobox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useItemOptions } from "@/features/items/queries";
import { useCreateItemRequest } from "@/features/item-requests/queries";
import {
  useCreateActionRequest,
  useTeamUsers,
  ACTION_TYPES,
  REQUEST_TEAMS,
  ACTION_TYPE_TEAMS,
} from "./queries";

// A stock-moving request type that lives alongside the action-request types in
// the same dropdown. It isn't an action request — it creates a real "For
// production" item request (maker-checker), so on approval the materials are
// transferred into the store.
const REQUEST_MATERIALS = "REQUEST_MATERIALS";

export function NewRequestForm({
  // The production stores this user may request for — scoped on the server
  // (a production-team user gets only their own; Admin/Director get all).
  productionStores = [],
}: {
  productionStores?: { id: string; name: string }[];
}) {
  const router = useRouter();
  const create = useCreateActionRequest();
  const createMaterials = useCreateItemRequest();
  const teamUsers = useTeamUsers();
  // Finished products — for the "Create a BoM" product picker.
  const { data: products = [] } = useItemOptions("product");
  // Component items — for the optional BoM draft.
  const { data: componentOptions = [] } = useItemOptions("bomComponent");
  // All items — for "Request production materials".
  const { data: allItems = [] } = useItemOptions();

  // Deep-link support: a link can pre-set ?type=, ?for= and (for materials)
  // ?store= — e.g. the "Request materials" button on a production team's page.
  const sp = useSearchParams();
  const spType = sp.get("type");
  const spStore = sp.get("store");
  // Production material requests now live in Manufacturing › Allocations &
  // Requests — this form no longer starts in (or offers) that mode.
  const startMaterials = false;
  const [type, setType] = useState(
    ACTION_TYPES.some((t) => t.value === spType) ? (spType as string) : "CREATE_BOM",
  );
  // Pre-select the store: the deep-linked one if the user may use it, else their
  // own store when they own exactly one (an individual team member).
  const [materialsStoreId, setMaterialsStoreId] = useState(
    spStore && productionStores.some((w) => w.id === spStore)
      ? spStore
      : productionStores.length === 1
        ? productionStores[0].id
        : "",
  );
  const [productId, setProductId] = useState("");
  const [forText, setForText] = useState(sp.get("for") ?? "");
  const [subject, setSubject] = useState("");
  const [details, setDetails] = useState("");
  const [sendTo, setSendTo] = useState("__default__");
  // Optional document draft the requester can pre-fill (shared across types).
  const [bomQty, setBomQty] = useState(1);
  const [sePurpose, setSePurpose] = useState("MATERIAL_RECEIPT");
  const [draftRemarks, setDraftRemarks] = useState("");
  // Seed one material row when the form opens straight into the materials type.
  const [lines, setLines] = useState<{ itemId: string; qty: number }[]>(
    startMaterials ? [{ itemId: "", qty: 1 }] : [],
  );

  const isMaterials = type === REQUEST_MATERIALS;
  const isBom = type === "CREATE_BOM";
  const isPo = type === "RAISE_PURCHASE_ORDER";
  const isSe = type === "RAISE_STOCK_ENTRY";
  const hasDraft = type !== "OTHER";
  // BoM uses a product picker; PO / Stock Entry use free-text "For".
  const productName =
    products.find((p) => p.id === productId)?.itemName ?? "";
  const forTitle = isBom ? productName : forText.trim();
  const isOther = type === "OTHER";
  // An "Other" request has no default team, so it must be addressed explicitly.
  const needsExplicitRecipient = isOther && sendTo === "__default__";
  const materialsReady =
    !!materialsStoreId && lines.some((l) => l.itemId && l.qty > 0);
  const canSubmit = isMaterials
    ? materialsReady
    : !!subject.trim() &&
      !!forTitle &&
      (!isBom || !!productId) &&
      !needsExplicitRecipient;

  // What the draft box calls itself per type.
  const draftLabel = isBom
    ? "BoM"
    : isPo
      ? "Purchase Order"
      : isSe
        ? "Stock Entry"
        : "";
  const linesLabel = isBom
    ? "Components"
    : isPo
      ? "Items to buy"
      : "Items";

  function submit() {
    // "Request production materials" → a real stock-moving item request, not an
    // action request. Approved in Distribution → Requests (transfers stock in).
    if (isMaterials) {
      const valid = lines.filter((l) => l.itemId && l.qty > 0);
      const homeWhById = new Map(allItems.map((it) => [it.id, it.defaultWarehouseId]));
      const firstHome = valid.map((l) => homeWhById.get(l.itemId)).find(Boolean) ?? "";
      createMaterials.mutate(
        {
          channel: "MANUFACTURING",
          priority: "NORMAL",
          requiredBy: null,
          sourceWarehouseId: firstHome as string,
          targetWarehouseId: materialsStoreId,
          usage: null,
          purpose: "For production",
          remarks: details.trim() || undefined,
          lines: valid.map((l) => ({ itemId: l.itemId, qty: l.qty })),
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
        } as any,
        {
          onSuccess: (r) =>
            router.push(`/stock/item-requests/${(r as { id: string }).id}`),
        },
      );
      return;
    }
    const filled = lines.filter((c) => c.itemId);
    const items = filled.map((c) => ({ itemId: c.itemId, qty: c.qty > 0 ? c.qty : 1 }));
    const remarks = draftRemarks.trim() || undefined;
    let draft: Record<string, unknown> | undefined;
    if (isBom && (items.length || remarks || bomQty !== 1)) {
      draft = { quantity: bomQty > 0 ? bomQty : 1, remarks, components: items };
    } else if (isPo && (items.length || remarks)) {
      draft = { remarks, items };
    } else if (isSe && (items.length || remarks)) {
      draft = { purpose: sePurpose, remarks, items };
    }
    create.mutate(
      {
        requestType: type,
        subject: subject.trim(),
        forTitle,
        details: details.trim() || undefined,
        refItemId: isBom && productId ? productId : undefined,
        draft,
        sendTo: sendTo === "__default__" ? undefined : sendTo,
      },
      { onSuccess: () => router.push("/approvals") },
    );
  }

  return (
    <Card>
      <CardContent className="space-y-4 py-6">
        <div className="grid gap-1.5">
          <label className="text-sm font-medium">What do you need?</label>
          <Select
            value={type}
            onValueChange={(v) => {
              setType(v);
              if (v === REQUEST_MATERIALS && lines.length === 0)
                setLines([{ itemId: "", qty: 1 }]);
            }}
          >
            <SelectTrigger className="sm:max-w-sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {ACTION_TYPES.map((t) => (
                <SelectItem key={t.value} value={t.value}>
                  {t.label}
                </SelectItem>
              ))}
              {/* Production material requests moved to Manufacturing ›
                  Allocations & Requests — not raised from here anymore. */}
            </SelectContent>
          </Select>
        </div>

        {isMaterials && (
          <>
            <div className="grid gap-1.5">
              <label className="text-sm font-medium">Production store</label>
              {productionStores.length === 1 ? (
                // Individual team member — locked to their own store.
                <div className="rounded-lg border bg-muted/30 px-3 py-2 text-sm sm:max-w-sm">
                  <span className="font-medium">{productionStores[0].name}</span>{" "}
                  <span className="text-muted-foreground">(your store)</span>
                </div>
              ) : productionStores.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  You&apos;re not assigned to a production team. Ask an admin to add
                  you to one, or raise this from the store&apos;s page.
                </p>
              ) : (
                // Admin / Director — can request for any store.
                <div className="sm:max-w-sm">
                  <Combobox
                    options={productionStores.map((w) => ({ value: w.id, label: w.name }))}
                    value={materialsStoreId}
                    onChange={setMaterialsStoreId}
                    placeholder="Which production store needs it…"
                    searchPlaceholder="Search stores…"
                  />
                </div>
              )}
              <p className="text-xs text-muted-foreground">
                On approval the materials are transferred into this store. Approved
                in Distribution › Requests.
              </p>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">Materials needed</label>
              {lines.map((row, i) => (
                <div key={i} className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <Combobox
                      options={allItems.map((o) => ({
                        value: o.id,
                        label: `${o.itemCode} — ${o.itemName}`,
                      }))}
                      value={row.itemId}
                      onChange={(v) =>
                        setLines((arr) =>
                          arr.map((x, j) => (j === i ? { ...x, itemId: v } : x)),
                        )
                      }
                      placeholder="Pick an item…"
                      searchPlaceholder="Search items…"
                    />
                  </div>
                  <Input
                    type="number"
                    min="0"
                    step="any"
                    className="w-24"
                    placeholder="Qty"
                    value={row.qty}
                    onChange={(e) =>
                      setLines((arr) =>
                        arr.map((x, j) =>
                          j === i
                            ? { ...x, qty: e.target.value === "" ? 0 : Number(e.target.value) }
                            : x,
                        ),
                      )
                    }
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-9"
                    onClick={() => setLines((arr) => arr.filter((_, j) => j !== i))}
                    disabled={lines.length === 1}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              ))}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setLines((arr) => [...arr, { itemId: "", qty: 1 }])}
              >
                <Plus className="size-4" /> Add item
              </Button>
            </div>

            <div className="grid gap-1.5">
              <label className="text-sm font-medium">Remarks (optional)</label>
              <Textarea
                rows={2}
                placeholder="What it's for…"
                value={details}
                onChange={(e) => setDetails(e.target.value)}
              />
            </div>
          </>
        )}

        {/* Action-request fields — hidden for the materials request, which uses
            the store + items block above. */}
        {!isMaterials && (
        <>
        {/* Type-aware "For". Create-a-BoM picks a real product so the BoM form
            can pre-select it; other types take free text (for now). */}
        {isBom ? (
          <div className="grid gap-1.5">
            <label className="text-sm font-medium">Product (finished good)</label>
            <div className="sm:max-w-sm">
              <Combobox
                options={products.map((p) => ({
                  value: p.id,
                  label: `${p.itemCode} — ${p.itemName}`,
                }))}
                value={productId}
                onChange={setProductId}
                placeholder="Pick the product that needs a BoM…"
                searchPlaceholder="Search products…"
              />
            </div>
            <p className="text-xs text-muted-foreground">
              Production will open a BoM form already set to this product.
            </p>
          </div>
        ) : (
          <div className="grid gap-1.5">
            <label className="text-sm font-medium">For (product / item)</label>
            <Input
              className="sm:max-w-sm"
              placeholder="e.g. Seeka City EV"
              value={forText}
              onChange={(e) => setForText(e.target.value)}
            />
          </div>
        )}

        {/* OPTIONAL draft — pre-fill the actual document fields if you know them.
            Totally optional; the team can edit everything when they build it. */}
        {hasDraft && (
          <div className="space-y-3 rounded-lg border border-dashed border-primary/40 bg-primary/[0.03] p-4">
            <div>
              <p className="text-sm font-medium">Draft the {draftLabel} (optional)</p>
              <p className="text-xs text-muted-foreground">
                Optional — fill in what you already know. Leave it blank and the
                team will build it from scratch. Either way they can edit
                everything before submitting.
              </p>
            </div>
            <div className="flex flex-wrap items-end gap-3">
              {isBom && (
                <div className="grid gap-1.5">
                  <label className="text-xs font-medium">BoM quantity</label>
                  <Input
                    type="number"
                    min="1"
                    step="1"
                    className="w-28"
                    value={bomQty}
                    onChange={(e) =>
                      setBomQty(e.target.value === "" ? 1 : Number(e.target.value))
                    }
                  />
                </div>
              )}
              {isSe && (
                <div className="grid gap-1.5">
                  <label className="text-xs font-medium">Purpose</label>
                  <Select value={sePurpose} onValueChange={setSePurpose}>
                    <SelectTrigger className="w-44">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="MATERIAL_RECEIPT">Material Receipt</SelectItem>
                      <SelectItem value="MATERIAL_ISSUE">Material Issue</SelectItem>
                      <SelectItem value="MATERIAL_TRANSFER">Material Transfer</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}
              <div className="grid flex-1 gap-1.5">
                <label className="text-xs font-medium">Remarks</label>
                <Input
                  placeholder="Optional notes for the team…"
                  value={draftRemarks}
                  onChange={(e) => setDraftRemarks(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-2">
              <label className="text-xs font-medium">{linesLabel} (optional)</label>
              {lines.map((row, i) => (
                <div key={i} className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <Combobox
                      options={componentOptions
                        .filter((o) => o.id !== productId)
                        .map((o) => ({
                          value: o.id,
                          label: `${o.itemCode} — ${o.itemName}`,
                        }))}
                      value={row.itemId}
                      onChange={(v) =>
                        setLines((arr) =>
                          arr.map((x, j) => (j === i ? { ...x, itemId: v } : x)),
                        )
                      }
                      placeholder="Pick an item…"
                      searchPlaceholder="Search items…"
                    />
                  </div>
                  <Input
                    type="number"
                    min="0"
                    step="0.001"
                    className="w-24"
                    value={row.qty}
                    onChange={(e) =>
                      setLines((arr) =>
                        arr.map((x, j) =>
                          j === i
                            ? { ...x, qty: e.target.value === "" ? 0 : Number(e.target.value) }
                            : x,
                        ),
                      )
                    }
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-9"
                    onClick={() => setLines((arr) => arr.filter((_, j) => j !== i))}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              ))}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setLines((arr) => [...arr, { itemId: "", qty: 1 }])}
              >
                <Plus className="size-4" /> Add item
              </Button>
            </div>
          </div>
        )}

        <div className="grid gap-1.5">
          <label className="text-sm font-medium">Subject</label>
          <Input
            placeholder="e.g. Need a BoM so we can plan production"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
          />
        </div>

        <div className="grid gap-1.5">
          <label className="text-sm font-medium">Details (optional)</label>
          <Textarea
            rows={3}
            placeholder="Anything the team should know…"
            value={details}
            onChange={(e) => setDetails(e.target.value)}
          />
        </div>

        <div className="grid gap-1.5">
          <label className="text-sm font-medium">Send to</label>
          <Select value={sendTo} onValueChange={setSendTo}>
            <SelectTrigger className="sm:max-w-sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__default__">
                Default team for this request
              </SelectItem>
              {REQUEST_TEAMS.filter((t) =>
                (ACTION_TYPE_TEAMS[type] ?? REQUEST_TEAMS.map((x) => x.role)).includes(
                  t.role,
                ),
              ).map((t) => (
                <SelectItem key={t.role} value={`role:${t.role}`}>
                  {t.label} team
                </SelectItem>
              ))}
              {(teamUsers.data ?? []).map((u) => (
                <SelectItem key={u.id} value={u.id}>
                  {u.name} · {u.role}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {needsExplicitRecipient && (
            <p className="text-xs text-amber-600 dark:text-amber-400">
              Pick a team or person — an &quot;Other&quot; request has no default
              recipient.
            </p>
          )}
        </div>
        </>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={() => router.push("/approvals")}>
            Cancel
          </Button>
          <Button
            disabled={!canSubmit || create.isPending || createMaterials.isPending}
            onClick={submit}
          >
            {create.isPending || createMaterials.isPending
              ? isMaterials
                ? "Raising…"
                : "Sending…"
              : isMaterials
                ? "Request materials"
                : "Send request"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
