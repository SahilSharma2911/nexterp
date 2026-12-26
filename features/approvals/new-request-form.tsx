"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useCreateActionRequest, useTeamUsers, REQUEST_TEAMS } from "./queries";

// A plain communication request: ask a team (or a specific person) to do
// something. No document drafts, no flow — it just lands in their inbox and
// they mark it done. Real document sign-offs (PO / BoM approvals) arrive here
// on their own; this form is only for "please do X".
export function NewRequestForm() {
  const router = useRouter();
  const create = useCreateActionRequest();
  const teamUsers = useTeamUsers();
  const sp = useSearchParams();

  const [subject, setSubject] = useState(sp.get("for") ?? "");
  const [details, setDetails] = useState("");
  const [sendTo, setSendTo] = useState("");

  const canSubmit = !!subject.trim() && !!sendTo;

  function submit() {
    create.mutate(
      {
        requestType: "OTHER",
        subject: subject.trim(),
        forTitle: subject.trim(),
        details: details.trim() || undefined,
        sendTo: sendTo || undefined,
      },
      { onSuccess: () => router.push("/approvals") },
    );
  }

  return (
    <Card>
      <CardContent className="space-y-4 py-6">
        <div className="grid gap-1.5">
          <label className="text-sm font-medium">What do you need?</label>
          <Input
            placeholder="e.g. Please check battery stock before Friday"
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
              <SelectValue placeholder="Pick a team or person" />
            </SelectTrigger>
            <SelectContent>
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
