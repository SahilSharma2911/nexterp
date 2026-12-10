import { Building2 } from "lucide-react";

export function PortalNotLinked() {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-3 rounded-xl border bg-card px-6 py-16 text-center">
      <span className="flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
        <Building2 className="size-6" />
      </span>
      <h1 className="text-lg font-semibold">No dealership linked</h1>
      <p className="text-sm text-muted-foreground">
        This login isn&apos;t attached to a dealership yet. Ask your Seeka Motors
        contact to link your account, then sign in again.
      </p>
    </div>
  );
}
