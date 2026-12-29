"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { UserPlus } from "lucide-react";
import { api } from "@/lib/axios";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

const EMPTY = {
  customerName: "",
  phone: "",
  email: "",
  pan: "",
  aadhaar: "",
  addressLine1: "",
  addressLine2: "",
  city: "",
  state: "",
  postalCode: "",
};

// Staff quick-add for a customer, mirroring the dealer-portal KYC form. Posts to
// the shared /api/customers endpoint (full customer master behind it).
export function AddCustomerDialog() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [d, setD] = useState(EMPTY);
  const set = (k: keyof typeof d) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setD((s) => ({ ...s, [k]: e.target.value }));

  async function save() {
    if (!d.customerName.trim()) return;
    setSaving(true);
    try {
      await api.post("/customers", {
        customerName: d.customerName.trim(),
        classification: "Independent",
        phone: d.phone,
        email: d.email,
        pan: d.pan,
        aadhaar: d.aadhaar,
        addressLine1: d.addressLine1,
        addressLine2: d.addressLine2,
        city: d.city,
        state: d.state,
        postalCode: d.postalCode,
        disabled: false,
      });
      toast.success("Customer added");
      setD(EMPTY);
      setOpen(false);
      router.refresh();
    } catch (e) {
      toast.error(
        (e as { response?: { data?: { message?: string } } })?.response?.data?.message ??
          "Could not add the customer",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <UserPlus className="size-4" /> Add customer
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Add customer</DialogTitle>
          <DialogDescription>Capture the buyer&apos;s contact and KYC details.</DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="space-y-1">
            <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">Contact</p>
            <div className="grid gap-2 sm:grid-cols-2">
              <Input placeholder="Full name *" value={d.customerName} onChange={set("customerName")} />
              <Input placeholder="Phone" value={d.phone} onChange={set("phone")} />
              <Input placeholder="Email" value={d.email} onChange={set("email")} className="sm:col-span-2" />
            </div>
          </div>

          <div className="space-y-1">
            <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">Identification (KYC)</p>
            <div className="grid gap-2 sm:grid-cols-2">
              <Input placeholder="PAN" value={d.pan} onChange={set("pan")} />
              <Input placeholder="Aadhaar no." value={d.aadhaar} onChange={set("aadhaar")} />
            </div>
          </div>

          <div className="space-y-1">
            <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">Address</p>
            <div className="grid gap-2 sm:grid-cols-2">
              <Input placeholder="Address line 1" value={d.addressLine1} onChange={set("addressLine1")} className="sm:col-span-2" />
              <Input placeholder="Address line 2" value={d.addressLine2} onChange={set("addressLine2")} className="sm:col-span-2" />
              <Input placeholder="City" value={d.city} onChange={set("city")} />
              <Input placeholder="State" value={d.state} onChange={set("state")} />
              <Input placeholder="Pincode" value={d.postalCode} onChange={set("postalCode")} />
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => setOpen(false)} disabled={saving}>Cancel</Button>
          <Button onClick={save} disabled={saving || !d.customerName.trim()}>
            {saving ? "Adding…" : "Add customer"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
