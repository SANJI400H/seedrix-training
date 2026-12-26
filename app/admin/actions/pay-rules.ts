"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { todayDubai } from "@/lib/ledger/dates";
import { CLASS_TYPES, STEPS } from "@/lib/ledger/pay-rules";
import type { ActionState } from "@/lib/portal/action-state";
import { requireOwner } from "@/lib/portal/auth";
import { confirmed, dbError, formObject, isoDate, money, zodErrors } from "@/lib/portal/forms";

const pct = z.coerce.number({ invalid_type_error: "Enter a number" }).min(0, "0 to 100").max(100, "0 to 100");
const PAST = "This date is in the past. Payments already saved keep their rate; payments you add later with an older date use the new one.";

const ruleSchema = z.object({
  starts_on: isoDate,
  new_pct: pct,
  renewal_pct: pct,
  card_fee_pct: pct.default(0),
  card_fee_fixed: money("Fixed fee").default(0),
});

/** Owner only. Adds a rule: saved payments keep the one they were saved with. */
export async function addPayRule(_: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase } = await requireOwner();
  const parsed = ruleSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodErrors(parsed.error);
  if (parsed.data.starts_on < todayDubai() && !confirmed(fd)) return { confirm: [PAST] };
  const { error } = await supabase.from("pay_rules").insert(parsed.data);
  if (error) return dbError(error);
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Saved. It applies to payments received from that date." };
}

/** Owner only. Saves the teacher rates that changed, from a start date. */
export async function addTeacherRates(_: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase } = await requireOwner();
  const f = formObject(fd);
  const date = isoDate.safeParse(f.starts_on);
  if (!date.success) return { error: "Enter the start date." };
  const rows: Array<{ starts_on: string; class_type: string; step: number; rate_aed: number }> = [];
  for (const class_type of CLASS_TYPES) {
    for (const step of STEPS) {
      const raw = f[`${class_type}_${step}`];
      const was = f[`was_${class_type}_${step}`];
      if (!raw && !was) continue; // never set, still not set
      const v = money("Rate").safeParse(raw);
      if (!raw || !v.success) return { error: "Enter a number for each rate. A saved rate can't be emptied." };
      if (String(v.data) !== was) rows.push({ starts_on: date.data, class_type, step, rate_aed: v.data });
    }
  }
  if (!rows.length) return { error: "No rate was changed." };
  if (date.data < todayDubai() && !confirmed(fd)) return { confirm: ["This date is in the past. Teacher pay already entered does not change."] };
  const { error } = await supabase.from("teacher_rates").insert(rows);
  if (error) return dbError(error);
  revalidatePath("/admin", "layout");
  return { ok: true, message: `${rows.length} rate(s) saved.` };
}

const priceSchema = z.object({
  price_aed: money("Price").refine((v) => v > 0, "Price must be more than zero"),
  confirmed: z.enum(["true", "false"]).transform((v) => v === "true"),
  on_sale: z.enum(["true", "false"]).transform((v) => v === "true"),
});

/** Owner only. Confirms or changes one package. Old invoices keep their own price. */
export async function savePrice(id: string, _: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase } = await requireOwner();
  const parsed = priceSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodErrors(parsed.error);
  const { data, error } = await supabase.from("price_list").update(parsed.data).eq("id", id).select("id");
  if (error) return dbError(error);
  if (!data?.length) return { error: "Only the owner can change prices." };
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Saved. The website changes only when the new prices are published there." };
}
