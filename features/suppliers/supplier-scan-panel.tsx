"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ScanLine, Camera } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { BarcodeCameraScanner } from "@/components/barcode-scanner";
import { fetchSupplierByBarcode } from "./api";

// Scan or type a barcode / supplier code to jump straight to that supplier.
export function SupplierScanPanel() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [scanOpen, setScanOpen] = useState(false);

  async function lookup(raw?: string) {
    const c = (raw ?? code).trim();
    if (!c || busy) return;
    setBusy(true);
    try {
      const sup = await fetchSupplierByBarcode(c);
      if (sup) {
        setCode("");
        router.push(`/buying/suppliers/${sup.id}`);
      } else {
        toast.error(`No supplier found for "${c}"`);
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Scan lookup failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="mb-6">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-sm">
          <ScanLine className="size-4 text-muted-foreground" />
          Scan a supplier
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="flex gap-2">
          <Input
            value={code}
            onChange={(e) => setCode(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                lookup();
              }
            }}
            placeholder="Scan or type a barcode / supplier code…"
            className="max-w-sm font-mono"
          />
          <Button variant="outline" onClick={() => lookup()} disabled={busy}>
            {busy ? "Looking up…" : "Find"}
          </Button>
          <Button
            variant="outline"
            size="icon"
            title="Scan with camera"
            onClick={() => setScanOpen(true)}
          >
            <Camera className="size-4" />
          </Button>
        </div>

        {scanOpen && (
          <div className="mt-4">
            <BarcodeCameraScanner
              title="Scan a supplier barcode"
              onClose={() => setScanOpen(false)}
              onDetected={(c) => {
                setScanOpen(false);
                setCode(c);
                lookup(c);
              }}
            />
          </div>
        )}
      </CardContent>
    </Card>
  );
}
