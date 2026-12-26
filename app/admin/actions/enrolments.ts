"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { todayDubai } from "@/lib/ledger/dates";
import { CLASS_TYPES } from "@/lib/ledger/pay-rules";
import type { ActionState } from "@/lib/portal/action-state";
import { requireManager, requireStaff } from "@/lib/portal/auth";
import { dbError, formObject, isoDate, optDate, optMoney, optText, optUuid, reqText, zodErrors } from "@/lib/portal/forms";
import { CLASS_STATUSES, DELIVERY_MODES, ENROLMENT_STATUSES } from "@/lib/portal/types";

const optInt = z
  .union([z.literal(""), z.undefined(), z.coerce.number().int("Use a whole number").min(0)])
  .transform((v) => (v === "" || v === undefined ? null : v));

const enrolmentSchema = z.object({
  student_id: z.string({ required_error: "Choose the student" }).uuid("Choose the student"),
  teacher_id: optUuid,
  rep_id: optUuid,
  course: reqText("Course"),
  delivery_mode: z.enum(DELIVERY_MODES).optional().transform((v) => v ?? null),
  start_date: optDate,
  classes: optInt,
  class_type: z.enum(CLASS_TYPES).optional().transform((v) => v ?? null),
  package_code: optText,
  agreed_fee: optMoney,
  teacher_due: optMoney,
  commission_due: optMoney,
  status: z.enum(ENROLMENT_STATUSES).default("active"),
  next_payment_date: optDate,
  schedule: optText,
  notes: optText,
});

export async function saveEnrolment(id: string | null, _: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase } = await requireManager();
  const parsed = enrolmentSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodErrors(parsed.error);
  const v = parsed.data;
  if (v.agreed_fee !== null && v.teacher_due !== null && v.teacher_due > v.agreed_fee && fd.get("confirm") !== "1") {
    return { confirm: ["Teacher pay is more than the agreed price, so Seedrix would lose money on this course."] };
  }
  if (id) {
    const { data, error } = await supabase.from("enrolments").update(v).eq("id", id).select("id");
    if (error) return dbError(error);
    if (!data?.length) return { error: "Enrolment not found" };
    revalidatePath(`/admin/enrolments/${id}`);
    return { ok: true, message: "Saved" };
  }
  const { data, error } = await supabase.from("enrolments").insert(v).select("id").single();
  if (error || !data) return dbError(error);
  revalidatePath("/admin/enrolments");
  redirect(`/admin/enrolments/${data.id}`);
}

const classSchema = z.object({
  held_on: isoDate,
  class_no: optInt,
  students_present: optInt,
  minutes: optInt,
  status: z.enum(CLASS_STATUSES).default("done"),
  teacher_pay: optMoney,
  notes: optText,
});

export async function saveClass(enrolmentId: string, classId: string | null, _: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase } = await requireStaff();
  const parsed = classSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodErrors(parsed.error);
  if (parsed.data.held_on > todayDubai()) return { error: "Log a class after it has happened.", fieldErrors: { held_on: "Not in the future" } };
  const row = {
    ...parsed.data,
    enrolment_id: enrolmentId,
    teacher_confirmed: fd.get("teacher_confirmed") === "on",
    client_confirmed: fd.get("client_confirmed") === "on",
  };
  const { data, error } = classId
    ? await supabase.from("classes").update(row).eq("id", classId).select("id")
    : await supabase.from("classes").insert(row).select("id");
  if (error) return dbError(error);
  if (!data?.length) return { error: "You can't change this class." };
  revalidatePath(`/admin/enrolments/${enrolmentId}`);
  return { ok: true, message: "Class saved" };
}

export async function answerQuestion(id: string, _: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase, me } = await requireManager();
  const parsed = z.object({ answer: reqText("Answer") }).safeParse(formObject(fd));
  if (!parsed.success) return zodErrors(parsed.error);
  const { data, error } = await supabase
    .from("record_questions")
    .update({ answer: parsed.data.answer, answered_by: me.staff.full_name, answered_on: todayDubai() })
    .eq("id", id)
    .select("id");
  if (error) return dbError(error);
  if (!data?.length) return { error: "Question not found" };
  revalidatePath("/admin/questions");
  return { ok: true, message: "Answer saved" };
}
