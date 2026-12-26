"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { classPay, payableClasses, planDates } from "@/lib/ledger/classes";
import { todayDubai } from "@/lib/ledger/dates";
import type { ActionState } from "@/lib/portal/action-state";
import { askOwner } from "@/lib/portal/approvals";
import { requireManager, requireOwner, requireStaff } from "@/lib/portal/auth";
import { dbError, formObject, isoDate, optText, zodErrors } from "@/lib/portal/forms";
import type { ClassLog } from "@/lib/portal/types";

const ids = (fd: FormData) => fd.getAll("class_ids").map(String).filter((v) => z.string().uuid().safeParse(v).success);

const planSchema = z.object({
  from: isoDate,
  count: z.coerce.number({ invalid_type_error: "How many classes?" }).int().min(1, "At least 1").max(60, "At most 60 at once"),
  minutes: z.coerce.number().int().min(15, "At least 15 minutes").max(480),
});

/** Adds planned classes on the chosen weekdays. */
export async function planClasses(enrolmentId: string, _: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase } = await requireStaff();
  const parsed = planSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodErrors(parsed.error);
  const days = fd.getAll("weekday").map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6);
  if (!days.length) return { error: "Choose at least one day of the week." };
  const { data: old, error: failed } = await supabase.from("classes").select("held_on, class_no").eq("enrolment_id", enrolmentId);
  if (failed) return dbError(failed);
  const taken = new Set((old ?? []).map((c) => c.held_on as string));
  let no = Math.max(0, ...(old ?? []).map((c) => Number(c.class_no ?? 0)));
  const dates = planDates(parsed.data.from, days, parsed.data.count).filter((d) => !taken.has(d));
  if (!dates.length) return { error: "These dates already have a class." };
  const { error } = await supabase
    .from("classes")
    .insert(dates.map((held_on) => ({ enrolment_id: enrolmentId, held_on, minutes: parsed.data.minutes, status: "planned", class_no: ++no })));
  if (error) return dbError(error);
  revalidatePath(`/admin/enrolments/${enrolmentId}`);
  return { ok: true, message: `${dates.length} class(es) planned.${dates.length < parsed.data.count ? " Dates that already had a class were skipped." : ""}` };
}

/** New parent link (stops the old one), or only stop it. */
export async function changeClassLink(enrolmentId: string, locale: "en" | "ar" | null, _: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase } = await requireStaff();
  const lang = locale === null ? null : fd.get("locale") === "ar" ? "ar" : "en";
  const { error } = await supabase.rpc("class_link_create", { p_enrolment: enrolmentId, p_locale: lang });
  if (error) return dbError(error);
  revalidatePath(`/admin/enrolments/${enrolmentId}`);
  return { ok: true, message: lang ? "New link ready. The old one no longer works." : "Link stopped." };
}

/** Owner only: confirm without the parent, with a note. */
export async function confirmClasses(enrolmentId: string, _: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase } = await requireOwner();
  const list = ids(fd);
  if (!list.length) return { error: "Choose at least one class." };
  const { data, error } = await supabase.rpc("confirm_classes", { p_ids: list, p_note: String(fd.get("note") ?? "").slice(0, 1000) });
  if (error) return dbError(error);
  revalidatePath(`/admin/enrolments/${enrolmentId}`);
  return { ok: true, message: `${data} class(es) confirmed.` };
}

const paySchema = z.object({ paid_on: isoDate, bank_ref: optText, note: optText });

/** One payout for the chosen confirmed classes. The owner pays at once; an admin asks. */
export async function payClasses(teacherId: string, _: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase, me } = await requireManager();
  const parsed = paySchema.safeParse(formObject(fd));
  if (!parsed.success) return zodErrors(parsed.error);
  if (parsed.data.paid_on > todayDubai()) return { error: "The date can't be in the future.", fieldErrors: { paid_on: "Not in the future" } };
  const list = ids(fd);
  if (!list.length) return { error: "Choose at least one class." };
  const { data, error: failed } = await supabase.from("classes").select("*").in("id", list);
  if (failed) return dbError(failed);
  const chosen = payableClasses((data ?? []) as ClassLog[], teacherId);
  if (chosen.length !== list.length) return { error: "Some of these classes can't be paid any more. Reload the page." };
  const row = { ...parsed.data, teacher_id: teacherId, classes: list, amount: classPay(chosen) };
  if (me.role !== "owner") return askOwner(supabase, fd, { kind: "teacher_payout", table: "classes", id: null, row });
  const { error } = await supabase.rpc("pay_classes", { p: row });
  if (error) return dbError(error);
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Payout recorded. Match it to the bank when the transfer shows on the statement." };
}
