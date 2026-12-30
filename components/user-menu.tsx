"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronsUpDown, LogOut, UserCog } from "lucide-react";
import { cn } from "@/lib/utils";
import { api } from "@/lib/axios";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ROLES, type Role } from "@/lib/permissions";

export function UserMenu({
  name,
  role,
  avatarUrl,
  email,
  variant = "header",
}: {
  name: string;
  role: Role;
  avatarUrl?: string;
  email?: string;
  /** header = round avatar button; sidebar = profile row (avatar, name, email); rail = avatar only. */
  variant?: "header" | "sidebar" | "rail";
}) {
  const router = useRouter();
  const roleLabel = ROLES.find((r) => r.value === role)?.label ?? role;
  const letters =
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? "")
      .join("") || "?";

  async function logout() {
    try {
      await api.post("/auth/logout");
    } catch {
      /* ignore */
    }
    router.replace("/login");
    router.refresh();
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        {variant === "sidebar" ? (
          <button
            type="button"
            className="flex w-full items-center gap-3 rounded-lg px-1.5 py-1.5 text-left transition-colors hover:bg-sidebar-accent"
          >
            <span className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary/10 text-xs font-semibold text-primary">
              {avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={avatarUrl} alt="" className="size-full object-cover" />
              ) : (
                <span>{letters}</span>
              )}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13.5px] font-semibold text-sidebar-foreground">{name}</span>
              <span className="block truncate text-xs text-muted-foreground">{email || roleLabel}</span>
            </span>
            <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" />
          </button>
        ) : (
        <Button
          variant="ghost"
          size="icon"
          className={cn(
            "size-8 overflow-hidden rounded-full border bg-primary/10 p-0 text-xs font-semibold text-primary",
            variant === "rail" ? "mx-auto flex size-9" : "ml-1",
          )}
        >
          {avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={avatarUrl} alt="" className="size-full object-cover" />
          ) : (
            <span>{letters}</span>
          )}
          <span className="sr-only">Account</span>
        </Button>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        side={variant === "header" ? "bottom" : "right"}
        className="w-52"
      >
        <div className="flex items-center gap-2 px-2 py-1.5">
          <span className="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full border bg-primary/10 text-xs font-semibold text-primary">
            {avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={avatarUrl} alt="" className="size-full object-cover" />
            ) : (
              <span>{letters}</span>
            )}
          </span>
          <span className="min-w-0">
            <p className="truncate text-sm font-medium">{name}</p>
            <p className="text-xs text-muted-foreground">{roleLabel}</p>
          </span>
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/account">
            <UserCog className="size-4" />
            My account
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem onClick={logout}>
          <LogOut className="size-4" />
          Log out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
