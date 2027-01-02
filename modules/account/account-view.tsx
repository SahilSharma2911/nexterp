"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Bell,
  Building2,
  Camera,
  ImagePlus,
  KeyRound,
  Loader2,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  User,
} from "lucide-react";
import { api } from "@/lib/axios";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ROLES } from "@/lib/permissions";
import type { MyAccount } from "@/lib/services/account";

async function uploadImage(file: File): Promise<string> {
  const fd = new FormData();
  fd.append("file", file);
  const res = await fetch("/api/uploads", { method: "POST", body: fd });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || "Upload failed");
  return data.url as string;
}

// Cover/banner image behind the profile header. Falls back to a soft gradient.
function BannerPicker({
  value,
  onChange,
}: {
  value: string | null;
  onChange: (url: string | null) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  async function pick(file: File) {
    setUploading(true);
    try {
      onChange(await uploadImage(file));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div className="relative h-40">
      {value ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={value} alt="" className="size-full object-cover" />
      ) : (
        <div className="size-full bg-gradient-to-br from-sky-100 via-indigo-100 to-violet-100 dark:from-slate-800 dark:via-indigo-950 dark:to-slate-900" />
      )}
      <div className="absolute right-3 top-3 flex items-center gap-2">
        {value && (
          <button
            type="button"
            onClick={() => onChange(null)}
            className="rounded-md bg-background/80 px-2 py-1 text-xs font-medium shadow backdrop-blur transition hover:text-destructive"
          >
            Remove
          </button>
        )}
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="inline-flex items-center gap-1.5 rounded-md bg-background/80 px-2.5 py-1 text-xs font-medium shadow backdrop-blur transition hover:bg-background"
        >
          {uploading ? <Loader2 className="size-3.5 animate-spin" /> : <ImagePlus className="size-3.5" />}
          Cover photo
        </button>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => e.target.files?.[0] && pick(e.target.files[0])}
      />
    </div>
  );
}

function initials(name: string) {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? "")
      .join("") || "?"
  );
}

// Circular avatar with an overlay camera button that uploads to /api/uploads.
function AvatarPicker({
  value,
  name,
  onChange,
}: {
  value: string | null;
  name: string;
  onChange: (url: string | null) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  async function pick(file: File) {
    setUploading(true);
    try {
      onChange(await uploadImage(file));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div className="relative">
      <div className="flex size-24 items-center justify-center overflow-hidden rounded-full bg-background text-2xl font-bold text-primary ring-4 ring-background shadow-md">
        {value ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={value} alt="" className="size-full object-cover" />
        ) : (
          <span className="bg-gradient-to-br from-blue-500/20 to-indigo-500/20 flex size-full items-center justify-center">
            {initials(name)}
          </span>
        )}
        {uploading && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/40">
            <Loader2 className="size-5 animate-spin text-white" />
          </div>
        )}
      </div>
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        className="absolute -bottom-0.5 -right-0.5 flex size-8 items-center justify-center rounded-full border-2 border-background bg-primary text-primary-foreground shadow transition hover:brightness-110"
        title="Change photo"
      >
        <Camera className="size-4" />
      </button>
      {value && (
        <button
          type="button"
          onClick={() => onChange(null)}
          className="absolute -top-1 -right-1 rounded-full bg-background px-1.5 text-xs text-muted-foreground shadow hover:text-destructive"
          title="Remove photo"
        >
          ✕
        </button>
      )}
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => e.target.files?.[0] && pick(e.target.files[0])}
      />
    </div>
  );
}

const dash = <span className="text-muted-foreground">—</span>;

export function AccountView({ me }: { me: MyAccount }) {
  const router = useRouter();
  const roleLabel = ROLES.find((r) => r.value === me.role)?.label ?? me.role;

  const [name, setName] = useState(me.name);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(me.avatarUrl);
  const [bannerUrl, setBannerUrl] = useState<string | null>(me.bannerUrl);
  const [savingProfile, setSavingProfile] = useState(false);
  const dirty =
    name.trim() !== me.name || avatarUrl !== me.avatarUrl || bannerUrl !== me.bannerUrl;

  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [savingPw, setSavingPw] = useState(false);

  const [emailOn, setEmailOn] = useState(me.emailNotifications);
  const [savingPref, setSavingPref] = useState(false);

  async function toggleEmail() {
    const nextVal = !emailOn;
    setEmailOn(nextVal); // optimistic
    setSavingPref(true);
    try {
      await api.patch("/me/notifications", { emailNotifications: nextVal });
      toast.success(nextVal ? "Email notifications on" : "Email notifications off");
    } catch (e: unknown) {
      setEmailOn(!nextVal); // revert
      toast.error(errMsg(e, "Could not update your preference"));
    } finally {
      setSavingPref(false);
    }
  }

  async function saveProfile() {
    if (!name.trim()) return toast.error("Name can't be empty");
    setSavingProfile(true);
    try {
      await api.patch("/me", { name: name.trim(), avatarUrl, bannerUrl });
      toast.success("Profile updated");
      router.refresh();
    } catch (e: unknown) {
      toast.error(errMsg(e, "Could not update profile"));
    } finally {
      setSavingProfile(false);
    }
  }

  async function savePassword() {
    if (next.length < 6) return toast.error("New password must be at least 6 characters");
    if (next !== confirm) return toast.error("New password and confirmation don't match");
    setSavingPw(true);
    try {
      await api.post("/me/password", { currentPassword: current, newPassword: next });
      toast.success("Password changed");
      setCurrent("");
      setNext("");
      setConfirm("");
    } catch (e: unknown) {
      toast.error(errMsg(e, "Could not change password"));
    } finally {
      setSavingPw(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Hero */}
      <div className="overflow-hidden rounded-2xl border bg-card shadow-sm">
        <BannerPicker value={bannerUrl} onChange={setBannerUrl} />
        <div className="flex flex-col gap-3 px-6 pb-5 sm:flex-row sm:items-end">
          <div className="-mt-12">
            <AvatarPicker value={avatarUrl} name={name} onChange={setAvatarUrl} />
          </div>
          <div className="flex-1 pb-1">
            <h2 className="text-xl font-bold tracking-tight">{name || "—"}</h2>
            <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
              <span>{me.email}</span>
              <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
                <ShieldCheck className="size-3" /> {roleLabel}
              </span>
            </p>
          </div>
          <Button onClick={saveProfile} disabled={!dirty || savingProfile} className="shrink-0">
            {savingProfile ? "Saving…" : "Save changes"}
          </Button>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        {/* Profile */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <User className="size-4 text-muted-foreground" /> Profile
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-1.5">
              <label className="text-xs font-medium text-muted-foreground">Full name</label>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" />
            </div>
            <div className="grid gap-1.5">
              <label className="text-xs font-medium text-muted-foreground">Email</label>
              <Input value={me.email} disabled />
              <p className="text-xs text-muted-foreground">Contact an admin to change your email.</p>
            </div>
          </CardContent>
        </Card>

        {/* Change password */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <KeyRound className="size-4 text-muted-foreground" /> Change password
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid gap-1.5">
              <label className="text-xs font-medium text-muted-foreground">Current password</label>
              <Input
                type="password"
                autoComplete="current-password"
                value={current}
                onChange={(e) => setCurrent(e.target.value)}
                placeholder="••••••••"
              />
            </div>
            <div className="grid gap-1.5">
              <label className="text-xs font-medium text-muted-foreground">New password</label>
              <Input
                type="password"
                autoComplete="new-password"
                value={next}
                onChange={(e) => setNext(e.target.value)}
                placeholder="At least 6 characters"
              />
            </div>
            <div className="grid gap-1.5">
              <label className="text-xs font-medium text-muted-foreground">Confirm new password</label>
              <Input
                type="password"
                autoComplete="new-password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                placeholder="Re-enter new password"
              />
            </div>
            <Button
              className="w-full"
              onClick={savePassword}
              disabled={savingPw || !current || !next || !confirm}
            >
              {savingPw ? "Changing…" : "Update password"}
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* Notifications */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-sm">
            <Bell className="size-4 text-muted-foreground" /> Notifications
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium">Email me notifications</p>
              <p className="text-xs text-muted-foreground">
                Approval requests, action requests and decision outcomes are emailed to{" "}
                <span className="font-medium">{me.email}</span>. The in-app bell is always on.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={emailOn}
              aria-label="Email me notifications"
              disabled={savingPref}
              onClick={toggleEmail}
              className={
                "relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors disabled:opacity-60 " +
                (emailOn ? "bg-primary" : "bg-input")
              }
            >
              <span
                className={
                  "inline-block size-5 transform rounded-full bg-white shadow transition-transform " +
                  (emailOn ? "translate-x-5" : "translate-x-0.5")
                }
              />
            </button>
          </div>
        </CardContent>
      </Card>

      {/* Dealership (dealer logins only) */}
      {me.dealer && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <Building2 className="size-4 text-muted-foreground" /> My dealership
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
            <Info label="Name" value={`${me.dealer.name} (${me.dealer.code})`} />
            <Info icon={User} label="Contact person" value={me.dealer.contactPerson} />
            <Info icon={Phone} label="Phone" value={me.dealer.phone} />
            <Info icon={Mail} label="Email" value={me.dealer.email} />
            <Info
              icon={MapPin}
              label="Location"
              value={[me.dealer.city, me.dealer.state].filter(Boolean).join(", ") || null}
            />
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function Info({
  icon: Icon,
  label,
  value,
}: {
  icon?: React.ElementType;
  label: string;
  value: string | null;
}) {
  return (
    <div className="flex items-start gap-2">
      {Icon && <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />}
      <div>
        <div className="text-xs text-muted-foreground">{label}</div>
        <div className="font-medium">{value ?? dash}</div>
      </div>
    </div>
  );
}

function errMsg(e: unknown, fallback: string) {
  return (e as { response?: { data?: { message?: string } } })?.response?.data?.message ?? fallback;
}
