"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { CheckCircle2, Eye, EyeOff } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

// Public: an invited user opens their one-time link and chooses a password.
export function AcceptInvite({ token }: { token: string }) {
  const [info, setInfo] = useState<{ name: string; email: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    fetch(`/api/auth/invite?token=${encodeURIComponent(token)}`)
      .then(async (r) => {
        const d = await r.json().catch(() => ({}));
        if (r.ok) setInfo(d);
        else setError(d.message || "This link isn't valid.");
      })
      .catch(() => setError("We couldn't reach the server."));
  }, [token]);

  const rule = pw.length >= 8 && /[A-Za-z]/.test(pw) && /\d/.test(pw);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!rule || pw !== pw2) return;
    setBusy(true); setError(null);
    try {
      const r = await fetch("/api/auth/invite", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token, password: pw }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) setError(d.message || "Couldn't set the password.");
      else setDone(true);
    } finally { setBusy(false); }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
      <Card className="w-full max-w-md">
        <CardContent className="space-y-6 py-4">
          <Image src="/brand/seeka-logo.png" alt="Seeka Motor" width={600} height={307} className="h-12 w-auto" priority />
          {done ? (
            <div className="space-y-4 text-center">
              <CheckCircle2 className="mx-auto size-12 text-emerald-600" />
              <h1 className="text-xl font-bold">Your password is set</h1>
              <p className="text-sm text-muted-foreground">Sign in with {info?.email} and your new password.</p>
              <Button asChild className="w-full"><Link href="/login">Go to sign in</Link></Button>
            </div>
          ) : !info ? (
            <div className="space-y-3">
              <h1 className="text-xl font-bold">Set your password</h1>
              <p role={error ? "alert" : undefined} className={error ? "text-sm font-medium text-destructive" : "text-sm text-muted-foreground"}>{error ?? "Checking your link…"}</p>
              {error && <Button asChild variant="outline"><Link href="/login">Go to sign in</Link></Button>}
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-4">
              <div>
                <h1 className="text-xl font-bold">Welcome, {info.name}</h1>
                <p className="mt-1 text-sm text-muted-foreground">Choose a password for <span className="font-medium text-foreground">{info.email}</span>.</p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="pw">New password</Label>
                <div className="relative">
                  <Input id="pw" type={show ? "text" : "password"} autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} className="pr-10" />
                  <button type="button" onClick={() => setShow((v) => !v)} className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-muted-foreground" aria-label={show ? "Hide password" : "Show password"}>
                    {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
                <p className={rule || !pw ? "text-xs text-muted-foreground" : "text-xs font-medium text-destructive"}>At least 8 characters, with letters and a number.</p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="pw2">Confirm password</Label>
                <Input id="pw2" type={show ? "text" : "password"} autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} />
                {pw2 && pw !== pw2 && <p className="text-xs font-medium text-destructive">Passwords don&apos;t match.</p>}
              </div>
              {error && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}
              <Button type="submit" className="w-full" disabled={busy || !rule || pw !== pw2}>{busy ? "Saving…" : "Set password"}</Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
