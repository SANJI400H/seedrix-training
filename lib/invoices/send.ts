import "server-only";
import { getTranslations } from "next-intl/server";
import { Resend } from "resend";
import type { InvoiceDoc } from "./document";
import { invoiceEmail, invoiceMessageText, whatsappUrlFor, type InvoiceMessageInput, type MessageLocale, type MessageT } from "./message";

function messageInput(d: InvoiceDoc, link: string): InvoiceMessageInput {
  return {
    clientName: d.invoice.client_name,
    studentName: d.student?.name ?? null,
    packageName: [d.invoice.service, d.invoice.description].filter(Boolean).join(": "),
    invoiceNumber: d.invoice.invoice_number,
    isPaid: d.progress.status === "paid",
    amountPaid: d.progress.paid,
    amountDue: d.progress.due,
    link,
    companyName: d.settings.trade_name || "Seedrix Learning",
  };
}

async function translator(locale: MessageLocale): Promise<MessageT> {
  const t = await getTranslations({ locale, namespace: "invoiceMessage" });
  return (key, values) => t(key as Parameters<typeof t>[0], values);
}

/** Email the invoice PDF and payment link to the client via Resend. */
export async function emailInvoice(d: InvoiceDoc, to: string, pdf: Buffer, link: string, locale: MessageLocale): Promise<{ ok: boolean; error?: string }> {
  const key = process.env.RESEND_API_KEY;
  if (!key) return { ok: false, error: "Email is not configured (RESEND_API_KEY missing)." };
  const resend = new Resend(key);
  const from = process.env.RESEND_FROM ?? "Seedrix Learning <noreply@seedrixlearning.ae>";
  const { subject, html } = invoiceEmail(await translator(locale), messageInput(d, link), locale);
  try {
    const r = await resend.emails.send({
      from,
      to,
      subject,
      html,
      attachments: [{ filename: `${d.invoice.invoice_number}.pdf`, content: pdf }],
    });
    if (r.error) return { ok: false, error: r.error.message };
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Send failed" };
  }
}

/** wa.me link with a message that links to the public invoice page. */
export async function whatsappInvoiceUrl(phone: string | null | undefined, d: InvoiceDoc, link: string, locale: MessageLocale): Promise<string | null> {
  return whatsappUrlFor(phone, invoiceMessageText(await translator(locale), messageInput(d, link)));
}
