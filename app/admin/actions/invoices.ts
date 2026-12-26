"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { loadInvoiceDoc, publicInvoiceUrl } from "@/lib/invoices/document";
import { buildClientInvoicePdf } from "@/lib/invoices/pdf";
import { emailInvoice, whatsappInvoiceUrl } from "@/lib/invoices/send";
import type { MessageLocale } from "@/lib/invoices/message";
import type { ActionState } from "@/lib/portal/action-state";
import { todayDubai } from "@/lib/ledger/dates";
import { requireManager, requireStaff } from "@/lib/portal/auth";
import { dbError, formObject, isoDate, money, optText, zodErrors } from "@/lib/portal/forms";
import { NEW_PAYMENT_METHODS } from "@/lib/portal/types";

const localeOf = (fd: FormData): MessageLocale => (fd.get("locale") === "ar" ? "ar" : "en");

function refresh(studentId: string | null | undefined, invoiceId: string) {
  revalidatePath(`/admin/invoices/${invoiceId}`);
  if (studentId) revalidatePath(`/admin/students/${studentId}`);
}

/** Email the PDF to the client (Resend). Each attempt is logged in invoice_sends (audited). */
export async function emailInvoiceAction(invoiceId: string, _: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase } = await requireStaff();
  const to = z.string().trim().email("Enter the client's email").safeParse(fd.get("to"));
  if (!to.success) return { error: to.error.issues[0]?.message };
  const doc = await loadInvoiceDoc(supabase, invoiceId);
  if (!doc) return { error: "Invoice not found" };
  if (doc.invoice.status === "cancelled") return { error: "This invoice is cancelled, so it can't be sent." };
  const pdf = await buildClientInvoicePdf(doc);
  const res = await emailInvoice(doc, to.data, pdf, publicInvoiceUrl(invoiceId, localeOf(fd)), localeOf(fd));
  const { error } = await supabase
    .from("invoice_sends")
    .insert({ invoice_id: invoiceId, channel: "email", recipient: to.data, ok: res.ok, error: res.error ?? null });
  if (error) return dbError(error);
  refresh(doc.invoice.student_id, invoiceId);
  return res.ok ? { ok: true, message: `Emailed to ${to.data}.` } : { error: `Not sent: ${res.error}` };
}

/** Log the WhatsApp share, then open wa.me with the invoice link. */
export async function whatsappInvoiceAction(invoiceId: string, fd: FormData) {
  const { supabase } = await requireStaff();
  const phone = String(fd.get("phone") ?? "").trim();
  const doc = await loadInvoiceDoc(supabase, invoiceId);
  if (!doc) redirect(`/admin/invoices/${invoiceId}?error=notfound`);
  if (doc.invoice.status === "cancelled") redirect(`/admin/invoices/${invoiceId}?error=cancelled`);
  const url = await whatsappInvoiceUrl(phone, doc, publicInvoiceUrl(invoiceId, localeOf(fd)), localeOf(fd));
  if (!url) redirect(`/admin/invoices/${invoiceId}?error=phone`);
  await supabase.from("invoice_sends").insert({ invoice_id: invoiceId, channel: "whatsapp", recipient: phone, ok: true });
  redirect(url);
}

export async function logLinkCopied(invoiceId: string) {
  const { supabase } = await requireStaff();
  await supabase.from("invoice_sends").insert({ invoice_id: invoiceId, channel: "link", ok: true });
  revalidatePath(`/admin/invoices/${invoiceId}`);
}

export async function cancelBill(invoiceId: string): Promise<ActionState> {
  const { supabase } = await requireStaff();
  const { error } = await supabase.rpc("cancel_bill_invoice", { p_invoice: invoiceId });
  if (error) return dbError(error);
  revalidatePath(`/admin/invoices/${invoiceId}`);
  return { ok: true, message: "Invoice cancelled." };
}

const websiteSchema = z.object({
  paid_on: isoDate,
  amount: money("Amount").refine((v) => v > 0, "Amount must be more than zero"),
  method: z.enum(NEW_PAYMENT_METHODS as ["bank_transfer", "card"]),
  bank_ref: optText,
});

/** Money for a website or quoted invoice: records the payment, client, student and course in one step. */
export async function recordWebsitePayment(invoiceId: string, _: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase } = await requireManager();
  const parsed = websiteSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodErrors(parsed.error);
  const v = parsed.data;
  if (v.paid_on > todayDubai()) return { error: "The date can't be in the future.", fieldErrors: { paid_on: "Not in the future" } };
  const { data, error } = await supabase.rpc("settle_website_invoice", {
    p_invoice: invoiceId,
    p_amount: v.amount,
    p_method: v.method,
    p_ref: v.bank_ref,
    p_paid_on: v.paid_on,
  });
  if (error) return dbError(error);
  if (!data) return { error: "This payment is already in the ledger. Reload the page." };
  revalidatePath("/admin", "layout");
  redirect(`/admin/payments/${data}?saved=1`);
}
