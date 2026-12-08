import type { Metadata } from "next";
import { pageAlternates } from "@/lib/seo";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { InquiryForm } from "@/components/forms/inquiry-form";
import { HowItWorks } from "@/components/marketing/how-it-works";
import { DELIVERY_VALUES, EMIRATE_VALUES, SERVICE_VALUES, type InquiryInput } from "@/lib/validation";

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function pick<T extends string>(values: readonly T[], raw: string | string[] | undefined): T | undefined {
  const v = Array.isArray(raw) ? raw[0] : raw;
  return values.includes(v as T) ? (v as T) : undefined;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "meta" });
  return { title: t("registerTitle"), description: t("registerDescription"), alternates: pageAlternates(locale, "/register") };
}

export default async function RegisterPage({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const q = await searchParams;
  const service = pick(SERVICE_VALUES, q.service);
  const emirate = pick(EMIRATE_VALUES, q.emirate) as InquiryInput["emirate"] | undefined;
  const delivery = pick(DELIVERY_VALUES, q.mode) as InquiryInput["deliveryMode"] | undefined;

  return (
    <>
      <div className="bg-seedrix-white py-6">
        <HowItWorks />
      </div>
      <InquiryForm defaultService={service} defaultEmirate={emirate} defaultDelivery={delivery} />
    </>
  );
}
