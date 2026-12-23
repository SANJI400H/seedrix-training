import { aed } from "@/lib/ledger/money";

export type MessageLocale = "en" | "ar";
/** The `invoiceMessage` translator for the client's language. */
export type MessageT = (key: string, values?: Record<string, string>) => string;

export type InvoiceMessageInput = {
  clientName: string;
  studentName: string | null;
  packageName: string;
  invoiceNumber: string;
  isPaid: boolean;
  amountPaid: number;
  amountDue: number;
  link: string;
  companyName: string;
};

/** The client's preferred language as staff record it ("Arabic", "English", "Other"). */
export function clientLocale(preferred: string | null | undefined): MessageLocale {
  return /^ar/i.test((preferred ?? "").trim()) ? "ar" : "en";
}

/** The text sent on WhatsApp. An unpaid invoice always carries the payment warning. */
export function invoiceMessageText(t: MessageT, m: InvoiceMessageInput): string {
  if (m.isPaid) {
    return [t("hello", { name: m.clientName }), t("receiptIntro", { amount: aed(m.amountPaid), number: m.invoiceNumber }), m.link, m.companyName].join("\n");
  }
  return [
    t("hello", { name: m.clientName }),
    t("billIntro", { number: m.invoiceNumber }),
    "",
    ...(m.studentName ? [t("student", { student: m.studentName })] : []),
    t("package", { package: m.packageName }),
    t("amount", { amount: aed(m.amountDue) }),
    "",
    t("payHere"),
    m.link,
    "",
    t("warning"),
    m.companyName,
  ].join("\n");
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export function invoiceEmail(t: MessageT, m: InvoiceMessageInput, locale: MessageLocale): { subject: string; html: string } {
  const rows = m.isPaid
    ? [`<p>${esc(t("receiptIntro", { amount: aed(m.amountPaid), number: m.invoiceNumber }))}</p>`]
    : [
        `<p>${esc(t("billIntro", { number: m.invoiceNumber }))}</p>`,
        "<ul>",
        m.studentName ? `<li>${esc(t("student", { student: m.studentName }))}</li>` : "",
        `<li>${esc(t("package", { package: m.packageName }))}</li>`,
        `<li><b>${esc(t("amount", { amount: aed(m.amountDue) }))}</b></li>`,
        "</ul>",
      ];
  const html = `<div style="font-family:sans-serif;line-height:1.6;color:#000;${locale === "ar" ? "direction:rtl;text-align:right;" : ""}">
<p>${esc(t("hello", { name: m.clientName }))}</p>
${rows.join("\n")}
<p><a href="${esc(m.link)}" style="display:inline-block;padding:12px 20px;border-radius:8px;background:#0f9444;color:#fff;font-weight:bold;text-decoration:none">${esc(t(m.isPaid ? "buttonReceipt" : "button"))}</a></p>
<p>${esc(m.link)}</p>
<p>${esc(t("attached"))}</p>
${m.isPaid ? "" : `<p><b>${esc(t("warning"))}</b></p>`}
<p>${esc(m.companyName)}</p>
</div>`;
  return {
    subject: t(m.isPaid ? "subjectReceipt" : "subjectBill", { number: m.invoiceNumber, company: m.companyName }),
    html,
  };
}

/** wa.me number: digits only, UAE numbers without a country code get 971. */
export function whatsappUrlFor(phone: string | null | undefined, text: string): string | null {
  const digits = (phone ?? "").replace(/\D/g, "").replace(/^00/, "");
  if (!digits) return null;
  const intl = digits.startsWith("0") ? "971" + digits.slice(1) : digits.length === 9 ? "971" + digits : digits;
  return `https://wa.me/${intl}?text=${encodeURIComponent(text)}`;
}
