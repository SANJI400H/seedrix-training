import ExcelJS from "exceljs";
import type { Cell, Grid } from "./parse";
import { TABS, type Column } from "./spec";

function plain(v: ExcelJS.CellValue): Cell {
  if (v === null || v === undefined) return null;
  if (v instanceof Date || typeof v !== "object") return v as Cell;
  if ("result" in v) return plain(v.result as ExcelJS.CellValue);
  if ("formula" in v || "sharedFormula" in v || "error" in v) return null;
  if ("richText" in v) return v.richText.map((r) => r.text).join("");
  if ("text" in v) return plain(v.text as ExcelJS.CellValue);
  return null;
}

export async function readWorkbook(data: ArrayBuffer): Promise<Map<string, Grid>> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(data);
  const out = new Map<string, Grid>();
  for (const { tab } of TABS) {
    const ws = wb.getWorksheet(tab);
    if (!ws) continue;
    const width = Math.min(ws.columnCount, 60);
    const grid: Grid = [];
    for (let r = 1; r <= Math.min(ws.rowCount, 20000); r++) {
      const row = ws.getRow(r);
      grid.push(Array.from({ length: width }, (_, i) => plain(row.getCell(i + 1).value)));
    }
    out.set(tab, grid);
  }
  return out;
}

const back = (c: Column, v: unknown): ExcelJS.CellValue => {
  if (v === null || v === undefined || v === "") return null;
  if (c.type === "date") return new Date(String(v).slice(0, 10) + "T00:00:00Z");
  if (c.type === "money" || c.type === "int") return Number(v);
  if (c.type === "bool") return v ? "Yes" : "No";
  if (c.type === "enum") return Object.entries(c.values ?? {}).find(([, x]) => x === v)?.[0] ?? String(v);
  return String(v);
};

/** Write rows (keyed by column key, or by header for display-only columns) in the master layout. */
export async function writeWorkbook(rows: Record<string, Array<Record<string, unknown>>>): Promise<ArrayBuffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Seedrix Learning CRM";
  for (const t of TABS) {
    const ws = wb.addWorksheet(t.tab, { views: [{ state: "frozen", xSplit: 2, ySplit: 1, showGridLines: false }] });
    ws.columns = t.columns.map((c) => ({ width: c.width ?? 14 }));
    const head = ws.addRow(t.columns.map((c) => c.header));
    head.height = 32;
    head.eachCell((cell) => {
      cell.font = { name: "Arial", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1F3A4D" } };
      cell.alignment = { wrapText: true, vertical: "middle" };
    });
    for (const r of rows[t.entity] ?? []) {
      const row = ws.addRow(t.columns.map((c) => back(c, r[c.key ?? c.header])));
      row.eachCell({ includeEmpty: true }, (cell, i) => {
        const c = t.columns[i - 1];
        cell.font = { name: "Arial", size: 10 };
        cell.alignment = { vertical: "top", wrapText: (c?.width ?? 0) >= 26 };
        if (c?.type === "money") cell.numFmt = "#,##0.00";
        if (c?.type === "date") cell.numFmt = "dd mmm yyyy";
        if (c?.type === "phone" || c?.type === "ref") cell.numFmt = "@";
      });
    }
    ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: t.columns.length } };
  }
  return (await wb.xlsx.writeBuffer()) as ArrayBuffer;
}
