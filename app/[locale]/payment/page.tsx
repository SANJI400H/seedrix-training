import type { Metadata } from "next";
import { pageAlternates } from "@/lib/seo";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { PaymentPanel } from "@/components/payment/payment-panel";
import { PACKAGES, SELF_SERVE_CODES } from "@/lib/packages";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "meta" });
  return { title: t("paymentTitle"), description: t("paymentDescription"), alternates: pageAlternates(locale, "/payment") };
}

export default async function PaymentPage({
  params,
  searchParams,
}: Props & { searchParams: Promise<{ paid?: string; invoice?: string; package?: string }> }) {
  const { locale } = await params;
  const query = await searchParams;
  setRequestLocale(locale);
  const tc = await getTranslations("catalog");
  const options = SELF_SERVE_CODES.map((code) => ({
    code,
    label: tc(`${code}.name`),
    priceAed: PACKAGES[code].priceAed,
  }));
  return (
    <PaymentPanel
      locale={locale}
      options={options}
      selected={query.package}
      paidInvoiceId={query.paid === "1" ? query.invoice : undefined}
    />
  );
}
