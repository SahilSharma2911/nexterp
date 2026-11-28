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
import { fmtQty } from "@/lib/format";
import { useBulkCreateBoms } from "./queries";
import {
  BULK_BOM_TEMPLATE,
  type BulkBomResult,
  type BulkBomRow,
} from "./bulk-schema";

type ParsedRow = BulkBomRow & { line: number };

function parseCsv(text: string): { rows: ParsedRow[]; errors: string[] } {
  const errors: string[] = [];
  const rows: ParsedRow[] = [];
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (!lines.length) return { rows, errors: ["The file is empty."] };

  // Skip a header row if present.
  let start = 0;
  if (/finished/i.test(lines[0]) && /component/i.test(lines[0])) start = 1;

  for (let i = start; i < lines.length; i++) {
    const lineNo = i + 1;
    const cols = lines[i].split(",").map((c) => c.trim());
    const [finishedCode, finishedQtyStr, componentCode, qtyStr, rateStr] = cols;
    if (!finishedCode || !componentCode) {
      errors.push(`Line ${lineNo}: finished_code and component_code are required`);
      continue;
    }
    const finishedQty = Number(finishedQtyStr);
    const qty = Number(qtyStr);
    if (!(finishedQty > 0)) {
      errors.push(`Line ${lineNo}: finished_qty must be a positive number`);
      continue;
    }
    if (!(qty > 0)) {
      errors.push(`Line ${lineNo}: qty must be a positive number`);
      continue;
    }
    const rate =
      rateStr === "" || rateStr == null ? undefined : Number(rateStr);
    if (rate != null && (Number.isNaN(rate) || rate < 0)) {
      errors.push(`Line ${lineNo}: rate must be a number ≥ 0`);
      continue;
    }
    rows.push({ finishedCode, finishedQty, componentCode, qty, rate, line: lineNo });
  }
  return { rows, errors };
}

export function BulkBomUpload() {
  const [rows, setRows] = useState<ParsedRow[]>([]);
  const [parseErrors, setParseErrors] = useState<string[]>([]);
  const [fileName, setFileName] = useState("");
  const [result, setResult] = useState<BulkBomResult | null>(null);
  const bulk = useBulkCreateBoms();

  function downloadTemplate() {
    const blob = new Blob([BULK_BOM_TEMPLATE], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "bom-bulk-template.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setResult(null);
    const text = await file.text();
    const parsed = parseCsv(text);
    setRows(parsed.rows);
    setParseErrors(parsed.errors);
  }

  function submit() {
    const payload: BulkBomRow[] = rows.map((r) => ({
      finishedCode: r.finishedCode,
      finishedQty: r.finishedQty,
      componentCode: r.componentCode,
      qty: r.qty,
      rate: r.rate,
    }));
    bulk.mutate(payload, { onSuccess: (res) => setResult(res) });
  }

  const bomCount = new Set(
    rows.map((r) => r.finishedCode.trim().toLowerCase()),
  ).size;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button asChild variant="outline" size="sm">
          <Link href="/manufacturing/bom">
            <ArrowLeft className="size-4" />
            Back to BOMs
          </Link>
        </Button>
        <Button variant="outline" size="sm" onClick={downloadTemplate}>
          <Download className="size-4" />
          Download CSV template
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Upload a CSV</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">
            One row per component. Columns:{" "}
            <code className="rounded bg-muted px-1 py-0.5 text-xs">
              finished_code, finished_qty, component_code, qty, rate
            </code>
            . Rows are grouped by finished item — each finished item becomes one
            BOM. Leave <code className="text-xs">rate</code> blank to use the
            item&apos;s valuation rate.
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
              {rows.length} valid row(s), {bomCount} BOM(s) to create.
            </p>
          )}
        </CardContent>
      </Card>

      {parseErrors.length > 0 && (
        <Card className="border-amber-300">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm text-amber-700">
              <AlertTriangle className="size-4" />
              {parseErrors.length} line(s) skipped while reading the file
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
            <Button onClick={submit} disabled={bulk.isPending}>
              <Upload className="size-4" />
              {bulk.isPending ? "Creating…" : `Create ${bomCount} BOM(s)`}
            </Button>
          </CardHeader>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-y text-left text-xs text-muted-foreground">
                  <th className="p-3 font-medium">Finished Item</th>
                  <th className="p-3 text-right font-medium">Produces</th>
                  <th className="p-3 font-medium">Component</th>
                  <th className="p-3 text-right font-medium">Qty</th>
                  <th className="p-3 text-right font-medium">Rate</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i} className="border-b last:border-0">
                    <td className="p-3 font-mono text-xs">{r.finishedCode}</td>
                    <td className="p-3 text-right tabular-nums">
                      {fmtQty(r.finishedQty)}
                    </td>
                    <td className="p-3 font-mono text-xs">{r.componentCode}</td>
                    <td className="p-3 text-right tabular-nums">
                      {fmtQty(r.qty)}
                    </td>
                    <td className="p-3 text-right tabular-nums text-muted-foreground">
                      {r.rate != null ? r.rate : "auto"}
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
              {result.created} BOM(s) created
              {result.errors.length ? `, ${result.errors.length} skipped` : ""}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {result.names.length > 0 && (
              <p className="text-muted-foreground">
                Created: {result.names.join(", ")}
              </p>
            )}
            {result.errors.length > 0 && (
              <ul className="list-inside list-disc space-y-0.5 text-xs text-muted-foreground">
                {result.errors.map((e, i) => (
                  <li key={i}>{e}</li>
                ))}
              </ul>
            )}
            <Button asChild variant="outline" size="sm">
              <Link href="/manufacturing/bom">View BOMs</Link>
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
