"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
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

  const [type, setType] = useState("CREATE_BOM");
  const [productId, setProductId] = useState("");
  const [forText, setForText] = useState("");
  const [subject, setSubject] = useState("");
  const [details, setDetails] = useState("");
  const [sendTo, setSendTo] = useState("__default__");

  const isBom = type === "CREATE_BOM";
  const productName =
    products.find((p) => p.id === productId)?.itemName ?? "";
  const forTitle = isBom ? productName : forText.trim();
  const canSubmit = !!subject.trim() && !!forTitle && (!isBom || !!productId);

  function submit() {
    create.mutate(
      {
        requestType: type,
        subject: subject.trim(),
        forTitle,
        details: details.trim() || undefined,
        refItemId: isBom && productId ? productId : undefined,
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
