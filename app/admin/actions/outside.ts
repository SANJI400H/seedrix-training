"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { todayDubai } from "@/lib/ledger/dates";
import type { ActionState } from "@/lib/portal/action-state";
import { requireOwner } from "@/lib/portal/auth";
import { dbError, formObject, isoDate, money, optText, optUuid, reqText, zodErrors } from "@/lib/portal/forms";

const reportSchema = z
  .object({
    paid_on: isoDate,
    student_id: z.string({ required_error: "Choose a student" }).uuid("Choose a student"),
    amount: money("Amount").refine((v) => v > 0, "Amount must be more than zero"),
    how: z.enum(["cash", "personal_account"]),
    received_by_staff_id: optUuid,
    received_by: optText,
    payer_name: optText,
    note: z.string({ required_error: "Write a note about what happened" }).min(1).max(5000),
  })
  .refine((v) => v.paid_on <= todayDubai(), { message: "The date can't be in the future", path: ["paid_on"] });

/** Owner only. This is a report, not a payment: it never counts as money received. */
export async function reportOutsidePayment(_: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase } = await requireOwner();
  const parsed = reportSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodErrors(parsed.error);
  const { error } = await supabase.from("outside_payment_reports").insert(parsed.data);
  if (error) return dbError(error);
  revalidatePath("/admin/outside");
  revalidatePath("/admin");
  return { ok: true, message: "Reported. It does not count as received until you match it to the bank." };
}

const settleSchema = z.object({
  bank_line_id: z.string({ required_error: "Choose the bank line" }).uuid("Choose the bank line"),
  invoice_id: optUuid,
});

/** The money reached the company account: one database step records it and matches it. */
export async function settleOutsideReport(id: string, _: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase } = await requireOwner();
  const parsed = settleSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodErrors(parsed.error);
  const { data, error } = await supabase.rpc("settle_outside_report", {
    p_report: id,
    p_bank_line: parsed.data.bank_line_id,
    p_invoice: parsed.data.invoice_id,
  });
  if (error || !data) return dbError(error);
  for (const p of ["/admin/outside", "/admin/payments", "/admin/bank", "/admin"]) revalidatePath(p);
  redirect(`/admin/payments/${data}?saved=1`);
}

export async function closeOutsideReport(id: string, _: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase } = await requireOwner();
  const parsed = z.object({ closed_reason: reqText("Reason") }).safeParse(formObject(fd));
  if (!parsed.success) return zodErrors(parsed.error);
  const { data, error } = await supabase
    .from("outside_payment_reports")
    .update({ closed: true, closed_reason: parsed.data.closed_reason })
    .eq("id", id)
    .is("client_payment_id", null)
    .select("id");
  if (error) return dbError(error);
  if (!data?.length) return { error: "This report can't be closed." };
  revalidatePath("/admin/outside");
  revalidatePath("/admin");
  return { ok: true, message: "Closed. It stays in the list and in the activity log." };
}
