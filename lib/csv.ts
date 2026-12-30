// RFC 4180 CSV → rows of cells. Handles quoted cells with commas, line breaks
// and doubled quotes (""), CRLF / LF endings, a UTF-8 BOM (Excel's "CSV UTF-8")
// and trailing blank lines. Each row keeps the file line it started on, so
// errors can point at the line the user sees in their spreadsheet.

export type CsvRow = { line: number; cells: string[] };

export function parseCsv(text: string): CsvRow[] {
  const src = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const rows: CsvRow[] = [];
  let cells: string[] = [];
  let cell = "";
  let quoted = false;
  let line = 1;
  let rowLine = 1;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
      } else {
        if (ch === "\n") line++;
        cell += ch;
      }
      continue;
    }
    if (ch === '"' && cell === "") quoted = true;
    else if (ch === ",") { cells.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      cells.push(cell);
      rows.push({ line: rowLine, cells });
      cells = []; cell = "";
      line++; rowLine = line;
    } else cell += ch;
  }
  if (cell !== "" || cells.length) { cells.push(cell); rows.push({ line: rowLine, cells }); }
  // Drop blank lines (a row of only empty cells).
  return rows.filter((r) => r.cells.some((c) => c.trim() !== ""));
}

/** Header cell → a stable key: "PIN Code" / "pin_code" / "Pincode" → "pincode". */
export const headerKey = (h: string) => h.trim().toLowerCase().replace(/[^a-z0-9]/g, "");
