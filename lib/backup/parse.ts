import { toE164 } from "@/lib/leads/phone";
import { TABS, type Column, type Entity, type Tab } from "./spec";

export type Cell = string | number | boolean | Date | null | undefined;
export type Grid = Cell[][];
export type Row = Record<string, string | number | boolean>;
export type Problem = { tab: string; row: number; ref: string | null; message: string };
export type Parsed = { payload: Record<Entity, Row[]>; problems: Problem[]; tabsFound: string[] };

const isoDay = (d: Date) => d.toISOString().slice(0, 10);

function realDate(y: number, m: number, d: number): string | null {
  const x = new Date(Date.UTC(y, m - 1, d));
  return x.getUTCFullYear() === y && x.getUTCMonth() === m - 1 && x.getUTCDate() === d ? isoDay(x) : null;
}

/** Real Excel dates, YYYY-MM-DD, or day/month/year as people type it here. */
export function parseDate(v: Cell): string | null {
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : isoDay(v);
  if (typeof v === "number") return v > 20000 && v < 80000 ? isoDay(new Date(Math.round((v - 25569) * 86400000))) : null;
  const s = String(v ?? "").trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return realDate(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  return m ? realDate(+m[3], +m[2], +m[1]) : null;
}

function convert(c: Column, v: Cell): { value?: string | number | boolean; error?: string } {
  if (v === null || v === undefined || (typeof v === "string" && !v.trim())) return {};
  const s = v instanceof Date ? isoDay(v) : String(v).replace(/\s+/g, " ").trim();
  switch (c.type) {
    case "date": {
      const d = parseDate(v);
      return d ? { value: d } : { error: `${c.header}: "${s}" is not a date` };
    }
    case "money": {
      const n = typeof v === "number" ? v : Number(s.replace(/,/g, "").replace(/^AED\s*|\s*AED$/i, ""));
      if (!Number.isFinite(n)) return { error: `${c.header}: "${s}" is not an amount` };
      return n < 0 ? { error: `${c.header}: cannot be negative` } : { value: Math.round(n * 100) / 100 };
    }
    case "int": {
      const n = Number(s);
      return Number.isInteger(n) && n >= 0 ? { value: n } : { error: `${c.header}: "${s}" is not a whole number` };
    }
    case "bool": {
      if (/^(yes|true|1|نعم)$/i.test(s)) return { value: true };
      if (/^(no|false|0|لا)$/i.test(s)) return { value: false };
      return { error: `${c.header}: choose Yes or No, not "${s}"` };
    }
    case "phone":
      return { value: toE164(s) ?? s };
    case "enum": {
      const hit = c.values?.[s.toLowerCase()];
      return hit ? { value: hit } : { error: `${c.header}: "${s}" is not in the list` };
    }
    default:
      // keep line breaks inside notes
      return { value: v instanceof Date ? s : String(v).replace(/\r\n?/g, "\n").replace(/[^\S\n]+/g, " ").trim().slice(0, 30000) };
  }
}

const NEEDED = /^name needed$/i;

function shape(t: Tab, row: Row): Row {
  if (t.entity === "questions" && /^\d+$/.test(String(row.external_ref ?? ""))) {
    row.external_ref = `Q-${String(row.external_ref).padStart(3, "0")}`;
  }
  if (t.entity === "students" && NEEDED.test(String(row.name ?? ""))) delete row.name;
  if (t.entity === "teachers") {
    if (NEEDED.test(String(row.name_ar ?? ""))) delete row.name_ar;
    // English name when we have it, otherwise the name as written
    row.name = row.name ?? row.name_ar ?? (row.phone ? `Name needed (${row.phone})` : "");
    if (!row.name) delete row.name;
  }
  if (t.entity === "leads") {
    if (NEEDED.test(String(row.name ?? ""))) row.name = `Name needed (${row.phone ?? "no phone"})`;
    if (row.last_action) row.notes = [row.notes, `Last action: ${row.last_action}`].filter(Boolean).join("\n");
    delete row.last_action;
  }
  if (t.entity === "client_payments") {
    const match = String(row.match ?? "").toLowerCase();
    delete row.match;
    row.method = row.method ?? "bank_transfer";
    if (match === "test payment") row.held = "Test transfer, not a client payment";
    else if (row.method === "cash" || row.method === "staff") row.held = "Cash and personal-account payments are not client payments. Use the owner's outside payments list";
    else if (!row.enrolment_ref) row.held = "No enrolment ID yet. Which client and course is it for?";
  }
  return row;
}

/** Read the workbook's tabs into rows the database import understands. Bad rows are reported, never guessed. */
export function parseWorkbook(tabs: Map<string, Grid>): Parsed {
  const payload = Object.fromEntries(TABS.map((t) => [t.entity, [] as Row[]])) as Record<Entity, Row[]>;
  const problems: Problem[] = [];
  const tabsFound: string[] = [];
  for (const t of TABS) {
    const grid = tabs.get(t.tab);
    if (!grid?.length) continue;
    tabsFound.push(t.tab);
    const heads = (grid[0] ?? []).map((h) => String(h ?? "").replace(/\s+/g, " ").trim().toLowerCase());
    const cols = t.columns
      .filter((c) => c.key)
      .map((c) => ({ c, i: [c.header, ...(c.aliases ?? [])].map((h) => heads.indexOf(h.toLowerCase())).find((i) => i >= 0) ?? -1 }))
      .filter((x) => x.i >= 0);
    const idCol = cols.find((x) => x.c.key === "external_ref");
    if (!idCol) {
      problems.push({ tab: t.tab, row: 1, ref: null, message: `The "${t.columns[0].header}" column is missing, so this tab was skipped` });
      continue;
    }
    const seen = new Set<string>();
    grid.slice(1).forEach((cells, n) => {
      const rowNo = n + 2;
      const row: Row = {};
      const errors: string[] = [];
      for (const { c, i } of cols) {
        const r = convert(c, cells[i]);
        if (r.error) errors.push(r.error);
        else if (r.value !== undefined) row[c.key as string] = r.value;
      }
      const ref = row.external_ref ? String(row.external_ref) : null;
      const filled = Object.keys(row).some((k) => k !== "external_ref" && row[k] !== false);
      if (!filled && !errors.length) return;
      if (!ref) {
        problems.push({ tab: t.tab, row: rowNo, ref, message: `${t.columns[0].header} is empty` });
        return;
      }
      if (!new RegExp(`^${t.idPrefix}-(C)?\\d+$`).test(ref) && !(t.entity === "questions" && /^\d+$/.test(ref))) {
        errors.push(`ID "${ref}" should look like ${t.idPrefix}-001`);
      }
      if (seen.has(ref)) errors.push(`ID ${ref} is used twice on this tab`);
      seen.add(ref);
      const shaped = shape(t, row);
      for (const k of t.required) {
        if (shaped[k] === undefined) errors.push(`${t.columns.find((c) => c.key === k)?.header ?? k} is empty`);
      }
      if ("amount" in shaped && t.entity !== "questions" && Number(shaped.amount) <= 0) errors.push("Amount must be more than zero");
      if (errors.length) problems.push({ tab: t.tab, row: rowNo, ref, message: errors.join("; ") });
      else payload[t.entity].push(shaped);
    });
  }
  return { payload, problems, tabsFound };
}
