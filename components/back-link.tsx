"use client";

import { useEffect, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { cn } from "@/lib/utils";

// "Back to where I came from": a short trail of the screens visited in this tab
// (sessionStorage), so a detail page's back link returns to the screen that
// opened it — the test-drive dashboard, a filtered list, the overview — instead
// of always the module's list. A filter change replaces the current step, so
// coming back lands on the list exactly as it was left.

type Step = { path: string; href: string; title: string };
const KEY = "nav-trail";
const MAX = 20;

function read(): Step[] {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? "[]") as Step[];
  } catch {
    return [];
  }
}
function write(trail: Step[]) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(trail.slice(-MAX)));
    window.dispatchEvent(new Event(KEY));
  } catch {
    /* storage unavailable — the back link falls back to the list */
  }
}

/** Page title without the app suffix: "Test Drives · Seeka CRM" → "Test Drives". */
const titleOf = () => document.title.split("·")[0].trim() || "previous page";

/** Mount once (app shell): records each screen as the user moves around. */
export function useNavTrail() {
  const pathname = usePathname();
  const sp = useSearchParams();
  const href = `${pathname}${sp.size ? `?${sp}` : ""}`;
  useEffect(() => {
    const trail = read();
    const last = trail[trail.length - 1];
    const prev = trail[trail.length - 2];
    const step = { path: pathname, href, title: last?.path === pathname ? last.title : "" };
    if (last?.path === pathname) trail[trail.length - 1] = step; // same screen, e.g. a filter changed
    else if (prev?.path === pathname) { trail.pop(); trail[trail.length - 1] = step; } // went back
    else trail.push(step);
    write(trail);
    // The title is set after render; record it once it's there.
    const t = setTimeout(() => {
      const now = read();
      if (now[now.length - 1]?.path === pathname) { now[now.length - 1].title = titleOf(); write(now); }
    }, 400);
    return () => clearTimeout(t);
  }, [pathname, href]);
}

const subscribe = (cb: () => void) => {
  window.addEventListener(KEY, cb);
  return () => window.removeEventListener(KEY, cb);
};
const snapshot = () => {
  try { return sessionStorage.getItem(KEY) ?? "[]"; } catch { return "[]"; }
};

/** "← Back to …" — the screen that opened this one, else the given list. */
export function BackLink({ fallbackHref, fallbackLabel, className }: { fallbackHref: string; fallbackLabel: string; className?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const raw = useSyncExternalStore(subscribe, snapshot, () => "[]");
  let trail: Step[] = [];
  try { trail = JSON.parse(raw); } catch { /* ignore */ }
  const last = trail[trail.length - 1];
  const prev = last?.path === pathname ? trail[trail.length - 2] : undefined;
  const cls = cn("inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground", className);

  if (prev)
    return (
      <button type="button" className={cls} onClick={() => router.back()}>
        <ArrowLeft className="size-3.5" /> Back to {prev.title || fallbackLabel}
      </button>
    );
  return (
    <Link href={fallbackHref} className={cls}>
      <ArrowLeft className="size-3.5" /> {fallbackLabel}
    </Link>
  );
}

/** Renders nothing; records the trail. Kept separate so it can sit in a Suspense boundary. */
export function NavTrail() {
  useNavTrail();
  return null;
}
