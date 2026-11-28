"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Download,
  Upload,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useImportItems } from "./queries";
import {
  ITEM_IMPORT_TEMPLATE,
  type ItemImportResult,
  type ItemImportRow,
} from "./bulk-schema";

type ParsedRow = ItemImportRow & { line: number };

// Minimal quote-aware CSV line splitter (handles "a,b" and escaped "").
function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) {
      if (c === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (c === '"') q = false;
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === ",") {
      out.push(cur);
      cur = "";
    } else cur += c;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

const truthy = (s?: string) =>
  ["yes", "y", "true", "1"].includes((s ?? "").trim().toLowerCase());
const num = (s?: string) => {
  const v = (s ?? "").trim();
  if (!v) return undefined;
  const n = Number(v);
  return Number.isNaN(n) ? undefined : n;
};

function parseCsv(text: string): { rows: ParsedRow[]; errors: string[] } {
  const errors: string[] = [];
  const rows: ParsedRow[] = [];
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (!lines.length) return { rows, errors: ["The file is empty."] };

  let start = 0;
  if (/item_code/i.test(lines[0])) start = 1;

  for (let i = start; i < lines.length; i++) {
    const lineNo = i + 1;
    const c = splitCsvLine(lines[i]);
    const [
      itemCode,
      itemName,
      classification,
      brand,
      uom,
      hsnCode,
      valuationRate,
      salesRate,
      reorderLevel,
      isStock,
      hasBatch,
      hasSerial,
    ] = c;
    if (!itemCode || !itemName) {
      errors.push(`Line ${lineNo}: item_code and item_name are required`);
      continue;
    }
    rows.push({
      itemCode,
      itemName,
      classification: classification || undefined,
      brand: brand || undefined,
      uom: uom || undefined,
      hsnCode: hsnCode || undefined,
      valuationRate: num(valuationRate),
      salesRate: num(salesRate),
      reorderLevel: num(reorderLevel),
      isStockItem: isStock === undefined || isStock === "" ? true : truthy(isStock),
      hasBatchNo: truthy(hasBatch),
      hasSerialNo: truthy(hasSerial),
      line: lineNo,
    });
  }
  return { rows, errors };
}

export function ItemImport() {
  const [rows, setRows] = useState<ParsedRow[]>([]);
  const [parseErrors, setParseErrors] = useState<string[]>([]);
  const [fileName, setFileName] = useState("");
  const [result, setResult] = useState<ItemImportResult | null>(null);
  const importItems = useImportItems();

  function downloadTemplate() {
    const blob = new Blob([ITEM_IMPORT_TEMPLATE], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "item-import-template.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setResult(null);
    const parsed = parseCsv(await file.text());
    setRows(parsed.rows);
    setParseErrors(parsed.errors);
  }

  function submit() {
    const payload: ItemImportRow[] = rows.map((r) => ({
      itemCode: r.itemCode,
      itemName: r.itemName,
      classification: r.classification,
      brand: r.brand,
      uom: r.uom,
      hsnCode: r.hsnCode,
      valuationRate: r.valuationRate,
      salesRate: r.salesRate,
      reorderLevel: r.reorderLevel,
      isStockItem: r.isStockItem,
      hasBatchNo: r.hasBatchNo,
      hasSerialNo: r.hasSerialNo,
    }));
    importItems.mutate(payload, { onSuccess: (res) => setResult(res) });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button asChild variant="outline" size="sm">
          <Link href="/stock/items">
            <ArrowLeft className="size-4" />
            Back to Items
          </Link>
        </Button>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={downloadTemplate}>
            <Download className="size-4" />
            Download template
          </Button>
          <Button asChild variant="outline" size="sm">
            {/* API file download, not a page nav */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href="/api/items/export">
              <Download className="size-4" />
              Export all items
            </a>
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Upload a CSV</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">
            Columns:{" "}
            <code className="rounded bg-muted px-1 py-0.5 text-xs">
              item_code, item_name, classification, brand, uom, hsn_code,
              valuation_rate, sales_rate, reorder_level, is_stock_item,
              has_batch, has_serial
            </code>
            . Rows are matched by <strong>item_code</strong> — existing codes are
            updated, new ones created. Booleans accept yes/no.
          </p>
          <input
            type="file"
            accept=".csv,text/csv"
            onChange={onFile}
            className="block w-full cursor-pointer rounded-md border bg-card text-sm file:mr-3 file:cursor-pointer file:border-0 file:bg-muted file:px-3 file:py-2 file:text-sm"
          />
          {fileName && (
            <p className="text-xs text-muted-foreground">
              Loaded <span className="font-medium">{fileName}</span> —{" "}
              {rows.length} valid row(s).
            </p>
          )}
        </CardContent>
      </Card>

      {parseErrors.length > 0 && (
        <Card className="border-amber-300">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm text-amber-700">
              <AlertTriangle className="size-4" />
              {parseErrors.length} line(s) skipped
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="list-inside list-disc space-y-0.5 text-xs text-muted-foreground">
              {parseErrors.slice(0, 12).map((e, i) => (
                <li key={i}>{e}</li>
              ))}
              {parseErrors.length > 12 && (
                <li>…and {parseErrors.length - 12} more</li>
              )}
            </ul>
          </CardContent>
        </Card>
      )}

      {rows.length > 0 && (
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle className="text-sm">Preview</CardTitle>
            <Button onClick={submit} disabled={importItems.isPending}>
              <Upload className="size-4" />
              {importItems.isPending
                ? "Importing…"
                : `Import ${rows.length} item(s)`}
            </Button>
          </CardHeader>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-y text-left text-xs text-muted-foreground">
                  <th className="p-3 font-medium">Code</th>
                  <th className="p-3 font-medium">Name</th>
                  <th className="p-3 font-medium">Classification</th>
                  <th className="p-3 font-medium">UOM</th>
                  <th className="p-3 text-right font-medium">Valuation</th>
                  <th className="p-3 text-right font-medium">Sales</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i} className="border-b last:border-0">
                    <td className="p-3 font-mono text-xs">{r.itemCode}</td>
                    <td className="p-3">{r.itemName}</td>
                    <td className="p-3">{r.classification ?? "—"}</td>
                    <td className="p-3">{r.uom ?? "Nos"}</td>
                    <td className="p-3 text-right tabular-nums">
                      {r.valuationRate ?? 0}
                    </td>
                    <td className="p-3 text-right tabular-nums">
                      {r.salesRate ?? 0}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {result && (
        <Card
          className={result.errors.length ? "border-amber-300" : "border-green-300"}
        >
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              {result.errors.length ? (
                <AlertTriangle className="size-4 text-amber-700" />
              ) : (
                <CheckCircle2 className="size-4 text-green-600" />
              )}
              {result.created} created, {result.updated} updated
              {result.errors.length ? `, ${result.errors.length} skipped` : ""}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {result.errors.length > 0 && (
              <ul className="list-inside list-disc space-y-0.5 text-xs text-muted-foreground">
                {result.errors.map((e, i) => (
                  <li key={i}>{e}</li>
                ))}
              </ul>
            )}
            <Button asChild variant="outline" size="sm">
              <Link href="/stock/items">View items</Link>
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
