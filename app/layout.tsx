import type { Metadata } from "next";
import { Manrope } from "next/font/google";
import "./globals.css";
import { cn } from "@/lib/utils";
import { Providers } from "@/components/providers";

const manrope = Manrope({
  subsets: ["latin"],
  variable: "--font-manrope",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Seeka Motor",
  description: "A generic ERP (ERPNext-modeled) on Next.js",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    // Single brand theme: accent locked to blue (picker hidden). Set the
    // attribute directly on <html> — no inline script needed, so it renders
    // server-side with no flash and no React "script tag" warning.
    <html
      lang="en"
      data-accent="blue"
      className={cn("h-full antialiased", manrope.variable, "font-sans")}
      suppressHydrationWarning
    >
      <body className="min-h-full bg-background text-foreground">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
