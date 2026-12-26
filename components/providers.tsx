"use client";

import { useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import { ThemeProvider } from "next-themes";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/sonner";

// next-themes inlines a <script> that sets the theme before first paint. It runs
// from the server HTML; when React later creates that element in the browser it
// logs "Encountered a script tag…". In the browser we mark it a data block
// (never executed — it already ran) so React stays quiet; hydration ignores the
// attribute difference (next-themes sets suppressHydrationWarning).
const THEME_SCRIPT_PROPS = typeof window === "undefined" ? undefined : ({ type: "application/json" } as const);

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            refetchOnWindowFocus: false,
            retry: 1,
          },
        },
      }),
  );

  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="light"
      enableSystem
      disableTransitionOnChange
      scriptProps={THEME_SCRIPT_PROPS}
    >
      <QueryClientProvider client={queryClient}>
        <TooltipProvider delayDuration={0}>
          <NuqsAdapter>{children}</NuqsAdapter>
        </TooltipProvider>
        <Toaster richColors position="top-right" />
      </QueryClientProvider>
    </ThemeProvider>
  );
}
