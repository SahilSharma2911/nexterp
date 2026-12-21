"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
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
import {
  useCreateActionRequest,
  useTeamUsers,
  ACTION_TYPES,
  REQUEST_TEAMS,
} from "./queries";

export function NewRequestForm() {
  const router = useRouter();
  const create = useCreateActionRequest();
  const teamUsers = useTeamUsers();
  // Finished products — for the "Create a BoM" product picker.
  const { data: products = [] } = useItemOptions("product");
  // Component items — for the optional BoM draft.
  const { data: componentOptions = [] } = useItemOptions("bomComponent");

  const [type, setType] = useState("CREATE_BOM");
  const [productId, setProductId] = useState("");
  const [forText, setForText] = useState("");
  const [subject, setSubject] = useState("");
  const [details, setDetails] = useState("");
  const [sendTo, setSendTo] = useState("__default__");
  // Optional BoM draft the requester can pre-fill.
  const [bomQty, setBomQty] = useState(1);
  const [bomRemarks, setBomRemarks] = useState("");
  const [comps, setComps] = useState<{ itemId: string; qty: number }[]>([]);

  const isBom = type === "CREATE_BOM";
  const productName =
    products.find((p) => p.id === productId)?.itemName ?? "";
  const forTitle = isBom ? productName : forText.trim();
  const canSubmit = !!subject.trim() && !!forTitle && (!isBom || !!productId);

  function submit() {
    const filledComps = comps.filter((c) => c.itemId);
    // Only attach a draft when the requester actually filled something in.
    const draft =
      isBom && (filledComps.length > 0 || bomRemarks.trim() || bomQty !== 1)
        ? {
            quantity: bomQty > 0 ? bomQty : 1,
            remarks: bomRemarks.trim() || undefined,
            components: filledComps.map((c) => ({
              itemId: c.itemId,
              qty: c.qty > 0 ? c.qty : 1,
            })),
          }
        : undefined;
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
          <Select value={type} onValueChange={setType}>
            <SelectTrigger className="sm:max-w-sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {ACTION_TYPES.map((t) => (
                <SelectItem key={t.value} value={t.value}>
                  {t.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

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

        {/* OPTIONAL BoM draft — pre-fill the actual BoM fields if you know them.
            Totally optional; Production can edit everything when they build it. */}
        {isBom && (
          <div className="space-y-3 rounded-lg border border-dashed border-primary/40 bg-primary/[0.03] p-4">
            <div>
              <p className="text-sm font-medium">Draft the BoM (optional)</p>
              <p className="text-xs text-muted-foreground">
                Optional — fill in what you already know (quantity, components,
                notes). Leave it blank and Production will build it from scratch.
                Either way they can edit everything before submitting.
              </p>
            </div>
            <div className="flex flex-wrap items-end gap-3">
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
              <div className="grid flex-1 gap-1.5">
                <label className="text-xs font-medium">Remarks</label>
                <Input
                  placeholder="Optional notes for Production…"
                  value={bomRemarks}
                  onChange={(e) => setBomRemarks(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-2">
              <label className="text-xs font-medium">Components (optional)</label>
              {comps.map((row, i) => (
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
                        setComps((arr) =>
                          arr.map((x, j) => (j === i ? { ...x, itemId: v } : x)),
                        )
                      }
                      placeholder="Pick a component item…"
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
                      setComps((arr) =>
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
                    onClick={() => setComps((arr) => arr.filter((_, j) => j !== i))}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              ))}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setComps((arr) => [...arr, { itemId: "", qty: 1 }])}
              >
                <Plus className="size-4" /> Add component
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
              {REQUEST_TEAMS.map((t) => (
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
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={() => router.push("/approvals")}>
            Cancel
          </Button>
          <Button disabled={!canSubmit || create.isPending} onClick={submit}>
            {create.isPending ? "Sending…" : "Send request"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
