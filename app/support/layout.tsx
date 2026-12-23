import Image from "next/image";
import Link from "next/link";
import { SupportNav } from "@/modules/crm/support-public/support-nav";

export const metadata = { title: "Customer Support · Seeka Motor" };

// Customer-facing shell for the public support pages — no app chrome, no login.
export default function SupportLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <Link href="/support" className="flex items-center gap-3">
            <Image src="/brand/seeka-logo.png" alt="Seeka Motor" width={600} height={307} className="h-9 w-auto" priority />
            <span className="border-l pl-3 text-sm font-semibold text-muted-foreground">Customer Support</span>
          </Link>
          <SupportNav />
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-8">{children}</main>
      <footer className="mx-auto max-w-3xl px-4 pb-10 text-center text-xs text-muted-foreground">
        Seeka Motor · We reply within working hours. For a breakdown or safety issue, call your dealer right away.
      </footer>
    </div>
  );
}
