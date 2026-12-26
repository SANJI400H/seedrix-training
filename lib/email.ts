import "server-only";
import { Resend } from "resend";
import { site } from "./site";
import { publicOrigin } from "./site-url";
import { composeMobile, type InquiryInput } from "./validation";

function getResend() {
  const key = process.env.RESEND_API_KEY;
  if (!key) return null;
  return new Resend(key);
}

function fromAddress() {
  return process.env.RESEND_FROM ?? `Seedrix Learning <${site.email}>`;
}

/** Emails the team and the family. Returns true when the team email was accepted by Resend. */
export async function notifyInquiry(input: InquiryInput): Promise<boolean> {
  const resend = getResend();
  const mobile = composeMobile(input.countryCode, input.nationalNumber);
  const team = process.env.SEEDRIX_TEAM_EMAIL ?? site.email;
  const isAr = input.locale === "ar";

  const clientSubject = isAr
    ? "استلمنا طلبك، وسيتواصل معك أحد مستشاري سيدركس خلال 10 دقائق"
    : "We have your request. A Seedrix consultant will contact you within 10 minutes";

  const clientBody = isAr
    ? `<p>مرحباً ${escapeHtml(input.fullName)}،</p>
       <p><strong>سيتواصل معك أحد مستشاري سيدركس خلال 10 دقائق.</strong></p>
       <p>إذا كنت تفضّل واتساب الآن: <a href="https://wa.me/${site.whatsapp}">واتساب</a></p>`
    : `<p>Hello ${escapeHtml(input.fullName)},</p>
       <p><strong>A Seedrix consultant will contact you within 10 minutes.</strong></p>
       <p>Prefer WhatsApp now? <a href="https://wa.me/${site.whatsapp}">Message us</a></p>`;

  const teamHtml = `
    <h2>New Seedrix inquiry</h2>
    <ul>
      <li>Name: ${escapeHtml(input.fullName)}</li>
      <li>Mobile: ${escapeHtml(mobile)}</li>
      <li>Email: ${escapeHtml(input.email)}</li>
      <li>Service: ${escapeHtml(input.service)}</li>
      <li>Emirate: ${escapeHtml(input.emirate)}</li>
      <li>Delivery: ${escapeHtml(input.deliveryMode)}</li>
      <li>Locale: ${escapeHtml(input.locale)}</li>
    </ul>
  `;

  if (!resend) {
    console.info("[email:dev] inquiry", { mobile, email: input.email, locale: input.locale });
    return false;
  }

  const [teamResult] = await Promise.all([
    resend.emails.send({
      from: fromAddress(),
      to: team,
      subject: `New inquiry: ${input.fullName} (${input.service})`,
      html: teamHtml,
    }),
    resend.emails.send({
      from: fromAddress(),
      to: input.email,
      subject: clientSubject,
      html: wrapEmail(clientBody, isAr),
    }),
  ]);
  if (teamResult.error) console.error("inquiry team email", teamResult.error);
  return !teamResult.error;
}

export async function sendPaymentConfirmation(opts: {
  to: string;
  locale: "en" | "ar";
  invoiceNumber: string;
  totalAed: string;
  pdf?: Buffer;
}) {
  const resend = getResend();
  const isAr = opts.locale === "ar";
  const subject = isAr
    ? `فاتورة سيدركس ${opts.invoiceNumber}: تم استلام الدفع`
    : `Seedrix invoice ${opts.invoiceNumber}: payment received`;
  const body = isAr
    ? `<p>تم استلام دفعك. رقم الفاتورة <strong>${escapeHtml(opts.invoiceNumber)}</strong>. المبلغ ${escapeHtml(opts.totalAed)} درهم.</p>`
    : `<p>Your payment was received. Invoice <strong>${escapeHtml(opts.invoiceNumber)}</strong>. Amount AED ${escapeHtml(opts.totalAed)}.</p>`;

  if (!resend) {
    console.info("[email:dev] payment", opts.invoiceNumber);
    return;
  }

  await resend.emails.send({
    from: fromAddress(),
    to: opts.to,
    subject,
    html: wrapEmail(body, isAr),
    attachments: opts.pdf
      ? [{ filename: `${opts.invoiceNumber}.pdf`, content: opts.pdf }]
      : undefined,
  });
}

export async function notifyRecruitPaid(opts: {
  recruitEmail?: string | null;
  invoiceNumber: string;
  clientName: string;
}) {
  const resend = getResend();
  const team = opts.recruitEmail || process.env.SEEDRIX_TEAM_EMAIL || site.email;
  if (!resend) return;
  await resend.emails.send({
    from: fromAddress(),
    to: team,
    subject: `Invoice ${opts.invoiceNumber} paid: ${opts.clientName}`,
    html: `<p>Invoice ${escapeHtml(opts.invoiceNumber)} for ${escapeHtml(opts.clientName)} is marked paid.</p>`,
  });
}

/** Money arrived online that could not be recorded against its invoice: a person must look. */
export async function notifyPaymentProblem(opts: {
  invoiceNumber: string;
  amountAed: number | null;
  reference: string;
  reason: string;
}) {
  const resend = getResend();
  if (!resend) return;
  const { error } = await resend.emails.send({
    from: fromAddress(),
    to: process.env.SEEDRIX_TEAM_EMAIL || site.email,
    subject: `CHECK: online payment not recorded for invoice ${opts.invoiceNumber}`,
    html: `<p>An online payment of ${opts.amountAed == null ? "an unknown amount" : `AED ${opts.amountAed.toFixed(2)}`} could not be recorded against invoice ${escapeHtml(opts.invoiceNumber)}.</p>
      <p>Reason: ${escapeHtml(opts.reason)}. Provider reference: ${escapeHtml(opts.reference)}.</p>
      <p>Check it in the N-Genius portal, then refund the client or record it by hand.</p>`,
  });
  if (error) console.error("payment problem email", error);
}

/** Tells the team a form is waiting. The answers stay in the staff portal, not in email. */
export async function notifyOnboarding(kind: "client" | "teacher" | "student") {
  const resend = getResend();
  if (!resend) return;
  const { error } = await resend.emails.send({
    from: fromAddress(),
    to: process.env.SEEDRIX_TEAM_EMAIL || site.email,
    subject: `New ${kind} onboarding form to review`,
    html: `<p>A ${kind} has sent an onboarding form. Review it in the staff portal: <a href="${publicOrigin()}/admin/onboarding">Onboarding</a>.</p>`,
  });
  if (error) console.error("onboarding email", error);
}

export async function notifyPermits(to: string[], rows: Array<{ teacher: string; expires_on: string; days_left: number }>) {
  const resend = getResend();
  if (!resend) return;
  const line = (r: (typeof rows)[number]) =>
    `<li>${escapeHtml(r.teacher)}: ${r.days_left < 0 ? "expired on" : "expires on"} ${r.expires_on}${r.days_left >= 0 ? ` (${r.days_left} days left)` : ". New matches are blocked"}</li>`;
  const { error } = await resend.emails.send({
    from: fromAddress(),
    to: to.length ? to : process.env.SEEDRIX_TEAM_EMAIL || site.email,
    subject: `Teacher permits to renew: ${rows.length}`,
    html: `<p>These teaching permits need attention:</p><ul>${rows.map(line).join("")}</ul><p><a href="${publicOrigin()}/admin/teachers">Open Teachers</a></p>`,
  });
  if (error) console.error("permit email", error);
}

function wrapEmail(inner: string, rtl: boolean) {
  return `<div style="font-family:sans-serif;line-height:1.6;color:#000;${rtl ? "direction:rtl;text-align:right;" : ""}">${inner}</div>`;
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
