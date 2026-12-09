"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { api } from "@/lib/axios";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type Cover = { id: string; label: string };

function err(e: unknown) {
  return (
    (e as { response?: { data?: { message?: string } } })?.response?.data
      ?.message ?? "Something went wrong"
  );
}

export function RegistrationActions({
  id,
  coverages,
}: {
  id: string;
  coverages: Cover[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  // Extend
  const [warrantyId, setWarrantyId] = useState(coverages[0]?.id ?? "");
  const [months, setMonths] = useState(12);
  const [km, setKm] = useState("");
  const [reason, setReason] = useState("");

  // Transfer
  const [toCustomer, setToCustomer] = useState("");
  const [note, setNote] = useState("");

  async function extend() {
    if (!warrantyId) return;
    setBusy(true);
    try {
      await api.post(`/warranty-registrations/${id}/extend`, {
        warrantyId,
        addedMonths: months,
        addedKm: km === "" ? null : Number(km),
        reason: reason || null,
      });
      toast.success("Coverage extended");
      setReason("");
      setKm("");
      router.refresh();
    } catch (e) {
      toast.error(err(e));
    } finally {
      setBusy(false);
    }
  }

  async function transfer() {
    if (!toCustomer.trim()) return;
    setBusy(true);
    try {
      await api.post(`/warranty-registrations/${id}/transfer`, {
        registrationId: id,
        toCustomer,
        note: note || null,
      });
      toast.success("Ownership transferred");
      setToCustomer("");
      setNote("");
      router.refresh();
    } catch (e) {
      toast.error(err(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Extend a coverage</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <Select value={warrantyId} onValueChange={setWarrantyId}>
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Coverage" />
            </SelectTrigger>
            <SelectContent>
              {coverages.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="flex gap-2">
            <Input
              type="number"
              min="0"
              value={months}
              onChange={(e) => setMonths(Number(e.target.value) || 0)}
              placeholder="Add months"
            />
            <Input
              type="number"
              min="0"
              value={km}
              onChange={(e) => setKm(e.target.value)}
              placeholder="Add km (optional)"
            />
          </div>
          <Input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Reason (optional)"
          />
          <Button size="sm" disabled={busy || !warrantyId} onClick={extend}>
            Extend coverage
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Transfer ownership</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <Input
            value={toCustomer}
            onChange={(e) => setToCustomer(e.target.value)}
            placeholder="New owner name"
          />
          <Input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Note (optional)"
          />
          <Button
            size="sm"
            variant="outline"
            disabled={busy || !toCustomer.trim()}
            onClick={transfer}
          >
            Transfer to new owner
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
