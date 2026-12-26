import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { ConfirmingPayment } from "@/components/payment/confirming-payment";
import { InvoicePay } from "@/components/payment/invoice-pay";
import { aed } from "@/lib/ledger/money";
import { enabledMethods } from "@/lib/payments/methods";
import { amountDue, invoicePageState } from "@/lib/payments/settle-plan";
import { loadSettings } from "@/lib/portal/data";
import { getSupabaseAdmin } from "@/lib/supabase";

type Props = { params: Promise<{ locale: string; id: string }> };

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "meta" });
  return { title: t("invoiceTitle"), description: t("paymentDescription") };
}

export default async function InvoicePayPage({
  params,
  searchParams,
}: Props & { searchParams: Promise<{ returned?: string }> }) {
  const { locale, id } = await params;
  const { returned } = await searchParams;
  setRequestLocale(locale);
  const t = await getTranslations("paymentPage");
  const supabase = getSupabaseAdmin();
  if (!supabase) notFound();

  const { data: invoice } = await supabase
    .from("invoices")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (!invoice) notFound();
  // staff-portal invoices (receipts / bills) show what was paid and what is due
  const portal = !!invoice.kind;
  const total = Number(invoice.total_aed);
  const paidAmount = portal ? Number(invoice.amount_paid ?? 0) : invoice.status === "paid" ? total : 0;
  const due = amountDue(invoice);
  const state = invoicePageState(invoice, returned === "1");
  const methods = state === "pay" ? enabledMethods() : [];
  const settings = state === "pay" ? await loadSettings(supabase) : null;
  const status: string = invoice.status;
  const statusLabel =
    status === "paid" ? t("statusPaid") : status === "partial" ? t("statusPartial") : status === "cancelled" ? t("statusCancelled") : t("statusUnpaid");
  const studentName = portal && invoice.student_id
    ? ((await supabase.from("students").select("name").eq("id", invoice.student_id).maybeSingle()).data?.name as string | undefined)
    : undefined;

  return (
    <article className="mx-auto max-w-xl px-4 py-14 sm:px-6">
      <h1 className="text-3xl font-bold text-seedrix-green">{state === "pay" ? t("payInvoice") : t("invoiceTitle")}</h1>
      {state === "pay" ? (
        <p className="mt-4 rounded-[8px] bg-seedrix-mint/20 px-4 py-3 text-sm font-bold">{t("payWarning")}</p>
      ) : null}
      <p
        className={`mt-6 inline-block rounded-full px-3 py-1 text-sm font-bold ${
          status === "paid" ? "bg-seedrix-green/15 text-seedrix-dark-green" : status === "partial" ? "bg-amber-100 text-amber-800" : status === "cancelled" ? "bg-seedrix-black/10" : "bg-red-100 text-red-700"
        }`}
      >
        {t("invoiceStatus")}: {statusLabel}
      </p>
      <dl className="mt-6 space-y-3 text-sm">
        {studentName ? (
          <div>
            <dt className="font-bold text-seedrix-dark-green">{t("invoiceStudent")}</dt>
            <dd>{studentName}</dd>
          </div>
        ) : null}
        <div>
          <dt className="font-bold text-seedrix-dark-green">{t("invoiceNumber")}</dt>
          <dd>{invoice.invoice_number}</dd>
        </div>
        <div>
          <dt className="font-bold text-seedrix-dark-green">{portal ? t("invoicePackage") : t("invoiceService")}</dt>
          <dd>
            {invoice.service}
            {invoice.description ? `: ${invoice.description}` : ""}
          </dd>
        </div>
        <div>
          <dt className="font-bold text-seedrix-dark-green">{t("invoiceAmount")}</dt>
          <dd>AED {aed(total)}</dd>
        </div>
        {portal ? (
          <>
            <div>
              <dt className="font-bold text-seedrix-dark-green">{t("amountPaid")}</dt>
              <dd>AED {aed(paidAmount)}</dd>
            </div>
            {invoice.kind === "bill" ? (
              <div>
                <dt className="font-bold text-seedrix-dark-green">{t("amountDue")}</dt>
                <dd className="font-bold">AED {aed(due)}</dd>
              </div>
            ) : null}
          </>
        ) : null}
        {invoice.recruit_name ? (
          <div>
            <dt className="font-bold text-seedrix-dark-green">
              {t("invoiceRecruit")}
            </dt>
            <dd>{invoice.recruit_name}</dd>
          </div>
        ) : null}
      </dl>
      {portal || status === "paid" ? (
        <a
          href={`/api/payments/invoice-pdf?id=${invoice.id}`}
          className="mt-8 inline-flex h-11 items-center rounded-[8px] border border-seedrix-green px-5 text-sm font-bold text-seedrix-green hover:bg-seedrix-green hover:text-seedrix-white"
        >
          {t("downloadPdf")}
        </a>
      ) : null}
      {state === "paid" ? <p className="mt-6 font-bold text-seedrix-green">{t("alreadyPaid")}</p> : null}
      {state === "confirming" ? <ConfirmingPayment retryHref={`/${locale}/payment/invoice/${invoice.id}`} /> : null}
      {state === "pay" ? (
        <>
          {methods.length ? (
            <section className="mt-8 rounded-[12px] border border-seedrix-green/40 p-5">
              <h2 className="text-lg font-bold text-seedrix-dark-green">{t("payOnlineTitle")}</h2>
              <InvoicePay invoiceId={invoice.id} locale={locale} methods={methods} amount={aed(due)} />
            </section>
          ) : null}
          {settings && (portal || settings.iban) ? (
            <section className="mt-6 rounded-[12px] border border-seedrix-darkest/10 p-5">
              <h2 className="text-lg font-bold text-seedrix-dark-green">
                {methods.length ? t("bankOrTitle") : t("bankTitle")}
              </h2>
              {settings.iban ? (
                <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
                  <dt>{t("bankAccountName")}</dt>
                  <dd className="font-bold">{settings.company_name}</dd>
                  <dt>{t("bankName")}</dt>
                  <dd className="font-bold">{settings.bank_name}</dd>
                  <dt>{t("bankIban")}</dt>
                  <dd className="break-all font-bold">
                    <bdi>{settings.iban}</bdi>
                  </dd>
                  <dt>{t("bankReference")}</dt>
                  <dd className="font-bold">
                    <bdi>{invoice.invoice_number}</bdi>
                  </dd>
                </dl>
              ) : (
                <p className="mt-2 text-sm">{t("payBalanceBank")}</p>
              )}
            </section>
          ) : methods.length ? null : (
            <p className="mt-6 text-sm font-bold">{t("onlineUnavailable")}</p>
          )}
        </>
      ) : null}
    </article>
  );
}
