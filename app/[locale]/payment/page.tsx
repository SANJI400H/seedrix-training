import type { Metadata } from "next";
import { pageAlternates } from "@/lib/seo";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { redirect } from "next/navigation";
import { PaymentPanel } from "@/components/payment/payment-panel";
import { enabledMethods } from "@/lib/payments/methods";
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
  // older return links: the invoice page shows the real status, this address proves nothing
  if (query.paid === "1" && /^[0-9a-f-]{36}$/i.test(query.invoice ?? "")) {
    redirect(`/${locale}/payment/invoice/${query.invoice}?returned=1`);
  }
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
      methods={enabledMethods()}
    />
  );
}
