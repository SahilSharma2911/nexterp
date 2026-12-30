"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { BookOpen, Menu, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { SessionUser } from "@/lib/session";
import { Button } from "@/components/ui/button";
import { SidebarNav } from "@/components/sidebar-nav";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { QuickSearch } from "@/components/quick-search";
import { ThemeToggle } from "@/components/theme-toggle";
import { NotificationBell } from "@/components/notification-bell";
import { UserMenu } from "@/components/user-menu";
import { SessionProvider } from "@/components/session-context";
import { NavTrail } from "@/components/back-link";

export function AppShell({
  children,
  user,
}: {
  children: React.ReactNode;
  user: SessionUser;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const pathname = usePathname();
  const profile = { name: user.name, email: user.email, role: user.role, avatarUrl: user.avatarUrl };

  // Restore the collapsed preference.
  useEffect(() => {
    setCollapsed(localStorage.getItem("sidebar-collapsed") === "1");
  }, []);

  function toggleCollapsed() {
    setCollapsed((c) => {
      const next = !c;
      localStorage.setItem("sidebar-collapsed", next ? "1" : "0");
      return next;
    });
  }

  // Close the mobile drawer on navigation.
  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  return (
    <div className="min-h-screen bg-background">
      {/* Desktop sidebar */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-30 hidden border-r border-sidebar-border bg-sidebar text-sidebar-foreground transition-[width] duration-200 lg:block",
          collapsed ? "w-16" : "w-64",
        )}
      >
        <SidebarNav
          role={user.role}
          nav={user.n}
          features={user.f}
          collapsed={collapsed}
          onToggleCollapse={toggleCollapsed}
          user={profile}
        />
      </aside>

      {/* Mobile drawer (always full width, never collapsed) */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            aria-label="Close menu"
            className="absolute inset-0 bg-black/50"
            onClick={() => setMobileOpen(false)}
          />
          <div className="absolute inset-y-0 left-0 w-72 border-r bg-sidebar text-sidebar-foreground shadow-xl">
            <Button
              variant="ghost"
              size="icon"
              className="absolute top-3 right-3 size-8"
              onClick={() => setMobileOpen(false)}
            >
              <X className="size-4" />
            </Button>
            <SidebarNav role={user.role} nav={user.n} features={user.f} onNavigate={() => setMobileOpen(false)} user={profile} />
          </div>
        </div>
      )}

      <div
        className={cn(
          "transition-[padding] duration-200",
          collapsed ? "lg:pl-16" : "lg:pl-64",
        )}
      >
        {/* Header: wide search on the left, quick actions on the right. */}
        <header className="sticky top-0 z-20 flex h-[72px] items-center gap-3 border-b bg-card px-4 lg:px-8">
          {/* Open drawer (mobile) */}
          <Button
            variant="ghost"
            size="icon"
            className="size-9 lg:hidden"
            onClick={() => setMobileOpen(true)}
          >
            <Menu className="size-4" />
            <span className="sr-only">Open menu</span>
          </Button>
          <Image
            src="/brand/seeka-logo.png"
            alt="Seeka Motors"
            width={600}
            height={307}
            className="h-9 w-auto lg:hidden"
            priority
          />

          <QuickSearch role={user.role} nav={user.n} features={user.f} className="hidden md:block" />

          <div className="ml-auto flex items-center gap-2">
            <Button asChild variant="ghost" size="sm" className="hidden gap-1.5 sm:flex">
              <Link href="/docs">
                <BookOpen className="size-4" />
                Docs
              </Link>
            </Button>
            <ThemeToggle />
            <NotificationBell />
            {/* On desktop the profile sits at the bottom of the sidebar. */}
            <span className="lg:hidden">
              <UserMenu name={user.name} role={user.role} avatarUrl={user.avatarUrl} />
            </span>
          </div>
        </header>

        <main className="mx-auto max-w-[1440px] px-4 py-5 lg:px-8 lg:py-6">
          <Suspense fallback={null}><NavTrail /></Suspense>
          <Breadcrumbs className="mb-4 hidden lg:flex" />
          <SessionProvider user={user}>{children}</SessionProvider>
        </main>
      </div>
    </div>
  );
}
