"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Building2, Copy, KeyRound, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { useSession } from "@/components/session-context";
import { generatePassword } from "@/lib/password";
import { useDeleteUser, useUpdateUser } from "./queries";
import type { UserRow } from "./schema";

export function CellAction({ user }: { user: UserRow }) {
  const router = useRouter();
  const me = useSession();
  const del = useDeleteUser();
  const update = useUpdateUser();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [reset, setReset] = useState<{ password: string } | null>(null);
  const isSelf = me.id === user.id;

  async function resetPassword() {
    const password = generatePassword();
    await update.mutateAsync({
      id: user.id,
      values: {
        name: user.name,
        email: user.email,
        role: user.role,
        disabled: user.disabled,
        dealerId: user.dealerId ?? "",
        password,
      },
    });
    setReset({ password });
  }

  return (
    <div className="text-right">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" className="size-8">
            <MoreHorizontal className="size-4" />
            <span className="sr-only">Open menu</span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuLabel>Actions</DropdownMenuLabel>
          {user.role === "DEALER" ? (
            // Dealer logins are managed on their dealership.
            <DropdownMenuItem
              disabled={!user.dealerId}
              onClick={() => user.dealerId && router.push(`/dms/dealers/${user.dealerId}`)}
            >
              <Building2 className="size-4" />
              Open dealership
            </DropdownMenuItem>
          ) : (
            <>
              <DropdownMenuItem
                onClick={() => router.push(`/settings/users/${user.id}/edit`)}
              >
                <Pencil className="size-4" />
                Edit
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={update.isPending}
                onClick={() => {
                  resetPassword().catch((e: Error) => toast.error(e.message));
                }}
              >
                <KeyRound className="size-4" />
                Reset password
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                variant="destructive"
                disabled={isSelf}
                onClick={() => setConfirmOpen(true)}
              >
                <Trash2 className="size-4" />
                Delete
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={<>Delete {user.name}?</>}
        description={<>This permanently removes {user.email} and their access. This action
              cannot be undone.</>}
        onConfirm={() => del.mutateAsync(user.id)}
      />

      <AlertDialog open={!!reset} onOpenChange={(o) => !o && setReset(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Password reset — copy it now</AlertDialogTitle>
            <AlertDialogDescription>
              {user.name}&apos;s new temporary password is shown only once. Share it
              with them; they can change it later.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {reset && (
            <div className="space-y-2 rounded-lg border bg-muted/40 p-3 text-sm">
              <div>
                <span className="text-muted-foreground">Email: </span>
                <span className="font-medium">{user.email}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <code className="rounded bg-background px-2 py-1 font-mono text-base">
                  {reset.password}
                </code>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    navigator.clipboard?.writeText(reset.password);
                    toast.success("Password copied");
                  }}
                >
                  <Copy className="size-4" /> Copy
                </Button>
              </div>
            </div>
          )}
          <AlertDialogFooter>
            <AlertDialogAction onClick={() => setReset(null)}>Done</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
