"use server";

import { revalidatePath } from "next/cache";
import { fetchImportLink } from "@/lib/backup/import-link";
import { parseWorkbook, type Problem } from "@/lib/backup/parse";
import { readWorkbook } from "@/lib/backup/xlsx";
import { requireOwner } from "@/lib/portal/auth";

export type ReportRow = { tab: string; ref: string | null; name: string | null; action: string; detail: string | null };
export type ImportState = { error?: string; committed?: boolean; report?: ReportRow[]; problems?: Problem[]; tabs?: string[] };

const MAX_BYTES = 900_000; // stays under the default 1 MB server action body limit

/** mode = "preview" (nothing is saved) or "import". Owner only, also enforced in the database. */
export async function importMaster(fd: FormData): Promise<ImportState> {
  const { supabase } = await requireOwner();
  let file = fd.get("file");
  const link = String(fd.get("link") ?? "").trim();
  if (link) {
    if (file instanceof File && file.size) return { error: "Choose a file or paste a link, not both." };
    const linked = await fetchImportLink(link, MAX_BYTES);
    if ("error" in linked) return linked;
    file = linked.file;
  }
  if (!(file instanceof File) || !file.size) return { error: "Choose the master or team workbook (.xlsx)." };
  if (!/\.xlsx$/i.test(file.name)) return { error: "Use an .xlsx file. In Google Sheets: File > Download > Microsoft Excel." };
  if (file.size > MAX_BYTES) return { error: "That file is too large (limit 900 KB)." };
  let parsed;
  try {
    parsed = parseWorkbook(await readWorkbook(await file.arrayBuffer()));
  } catch {
    return { error: "That file could not be read as an Excel workbook." };
  }
  if (!parsed.tabsFound.length) return { error: "No tabs from the master workbook were found in this file." };
  const commit = fd.get("mode") === "import";
  const { data, error } = await supabase.rpc("import_master_workbook", {
    p: parsed.payload,
    p_overwrite: fd.get("overwrite") === "on",
    p_commit: commit,
  });
  if (error) return { error: `Nothing was saved. ${error.message}`, problems: parsed.problems };
  if (commit) revalidatePath("/admin", "layout");
  return { committed: commit, report: (data ?? []) as ReportRow[], problems: parsed.problems, tabs: parsed.tabsFound };
}
