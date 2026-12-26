import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { InquiryForm } from "@/components/forms/inquiry-form";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { AREA_SCHEMA_NAME, AREA_SLUGS, isAreaSlug } from "@/lib/areas";
import { OFFER_CARDS } from "@/lib/services";
import { ldJson, organizationLd, pageAlternates, siteUrl, shareImage } from "@/lib/seo";

type Props = { params: Promise<{ locale: string; emirate: string }> };

export function generateStaticParams() {
  return AREA_SLUGS.map((emirate) => ({ emirate }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, emirate } = await params;
  if (!isAreaSlug(emirate)) return {};
  const t = await getTranslations({ locale, namespace: "areas" });
  return {
    title: t(`${emirate}.metaTitle`),
    description: t(`${emirate}.metaDescription`),
    alternates: pageAlternates(locale, `/tutors/${emirate}`),
    openGraph: {
      title: t(`${emirate}.metaTitle`),
      description: t(`${emirate}.metaDescription`),
      locale: locale === "ar" ? "ar_AE" : "en_AE",
      type: "website",
      images: [shareImage(locale)],
    },
  };
}

export default async function EmiratePage({ params }: Props) {
  const { locale, emirate } = await params;
  setRequestLocale(locale);
  if (!isAreaSlug(emirate)) notFound();

  const t = await getTranslations("areas");
  const to = await getTranslations("offer");
  const tw = await getTranslations("why");

  const neighbourhoods = t(`${emirate}.areas`).split(/[,،]\s*/);
  const faqs = [
    { q: t(`${emirate}.faq1q`), a: t(`${emirate}.faq1a`) },
    { q: t(`${emirate}.faq2q`), a: t(`${emirate}.faq2a`) },
    { q: t("sharedFaqPermitQ"), a: t("sharedFaqPermitA") },
    { q: t("sharedFaqPayQ"), a: t("sharedFaqPayA") },
  ];
  const url = `${siteUrl}/${locale}/tutors/${emirate}`;
  const structured = {
    "@context": "https://schema.org",
    "@graph": [
      organizationLd,
      {
        "@type": "Service",
        "@id": `${url}#service`,
        name: t(`${emirate}.h1`),
        serviceType: "Private tutoring",
        provider: { "@id": organizationLd["@id"] },
        areaServed: { "@type": "AdministrativeArea", name: AREA_SCHEMA_NAME[emirate] },
        availableChannel: { "@type": "ServiceChannel", serviceUrl: url },
        inLanguage: locale,
      },
      {
        "@type": "FAQPage",
        mainEntity: faqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Seedrix Learning", item: `${siteUrl}/${locale}` },
          { "@type": "ListItem", position: 2, name: t("hubTitle"), item: `${siteUrl}/${locale}/tutors` },
          { "@type": "ListItem", position: 3, name: t(`${emirate}.name`), item: url },
        ],
      },
    ],
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(structured) }} />
      <article className="mx-auto max-w-4xl px-4 py-14 sm:px-6">
        <nav aria-label="Breadcrumb" className="text-sm text-seedrix-black/60">
          <Link href="/tutors" className="hover:text-seedrix-green">
            {t("hubTitle")}
          </Link>
          <span className="mx-2">/</span>
          <span>{t(`${emirate}.name`)}</span>
        </nav>
        <h1 className="mt-4 text-3xl font-bold text-seedrix-green sm:text-4xl">{t(`${emirate}.h1`)}</h1>
        <p className="mt-5 text-lg leading-relaxed">{t(`${emirate}.intro`)}</p>
        <p className="mt-4 leading-relaxed text-seedrix-black/80">{t(`${emirate}.local`)}</p>

        <section className="mt-10">
          <h2 className="text-xl font-bold text-seedrix-dark-green">
            {t("neighbourhoodsTitle", { name: t(`${emirate}.name`) })}
          </h2>
          <ul className="mt-4 flex flex-wrap gap-2">
            {neighbourhoods.map((n) => (
              <li
                key={n}
                className="rounded-full border border-seedrix-green/30 bg-seedrix-mint/15 px-3 py-1 text-sm"
              >
                {n}
              </li>
            ))}
          </ul>
          <p className="mt-3 text-sm text-seedrix-black/60">{t("onlineNote")}</p>
        </section>

        <section className="mt-12">
          <h2 className="text-xl font-bold text-seedrix-dark-green">
            {t("servicesTitle", { name: t(`${emirate}.name`) })}
          </h2>
          <ul className="mt-5 grid gap-4 sm:grid-cols-2">
            {OFFER_CARDS.map((card) => (
              <li key={card.slug}>
                <Link
                  href={`/services/${card.slug}`}
                  className="block h-full rounded-[12px] border border-seedrix-darkest/10 p-5 transition-colors hover:border-seedrix-green/40"
                >
                  <h3 className="font-bold text-seedrix-dark-green">{to(card.titleKey)}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-seedrix-black/75">{to(card.bodyKey)}</p>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section className="mt-12">
          <h2 className="text-xl font-bold text-seedrix-dark-green">{t("whyTitle")}</h2>
          <ul className="mt-4 space-y-3 leading-relaxed">
            <li><b>{tw("vettedTitle")}.</b> {tw("vettedBody")}</li>
            <li><b>{tw("flexTitle")}.</b> {tw("flexBody")}</li>
            <li><b>{tw("payTitle")}.</b> {tw("payBody")}</li>
          </ul>
        </section>

        <section className="mt-12">
          <h2 className="text-xl font-bold text-seedrix-dark-green">{t("faqTitle")}</h2>
          <Accordion type="single" collapsible className="mt-4">
            {faqs.map((f, i) => (
              <AccordionItem key={f.q} value={`faq-${i}`}>
                <AccordionTrigger>{f.q}</AccordionTrigger>
                <AccordionContent>{f.a}</AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </section>

        <section className="mt-12">
          <h2 className="text-xl font-bold text-seedrix-dark-green">{t("otherAreasTitle")}</h2>
          <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm">
            {AREA_SLUGS.filter((s) => s !== emirate).map((s) => (
              <li key={s}>
                <Link href={`/tutors/${s}`} className="text-seedrix-green hover:underline">
                  {t("linkLabel", { name: t(`${s}.name`) })}
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <Button asChild size="lg" className="mt-12">
          <Link href="/register">{t("cta")}</Link>
        </Button>
      </article>
      <InquiryForm defaultEmirate={emirate} />
    </>
  );
}
