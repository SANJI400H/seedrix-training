import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { InquiryForm } from "@/components/forms/inquiry-form";
import { PackageCard } from "@/components/marketing/package-card";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { AREA_SLUGS } from "@/lib/areas";
import { packagesFor } from "@/lib/packages";
import { ldJson, organizationLd, pageAlternates, siteUrl } from "@/lib/seo";
import {
  CREDENTIAL_VERIFIED_SLUGS,
  FORM_SERVICE_BY_SLUG,
  SERVICE_SCHEMA_TYPE,
  SERVICE_SLUGS,
  isProfessional,
  isServiceSlug,
} from "@/lib/services";

type Props = { params: Promise<{ locale: string; slug: string }> };

export function generateStaticParams() {
  return SERVICE_SLUGS.map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!isServiceSlug(slug)) return {};
  const t = await getTranslations({ locale, namespace: "serviceDetail" });
  return {
    title: t(`${slug}.metaTitle`),
    description: t(`${slug}.metaDescription`),
    alternates: pageAlternates(locale, `/services/${slug}`),
  };
}

export default async function ServiceDetailPage({ params }: Props) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  if (!isServiceSlug(slug)) notFound();

  const t = await getTranslations("serviceDetail");
  const tc = await getTranslations("catalog");
  const ta = await getTranslations("areas");
  const service = slug;
  const professional = isProfessional(service);
  const packages = packagesFor(service);
  const faqs = [1, 2, 3].map((n) => ({ q: t(`${service}.faq${n}q`), a: t(`${service}.faq${n}a`) }));
  const url = `${siteUrl}/${locale}/services/${service}`;

  const structured = {
    "@context": "https://schema.org",
    "@graph": [
      organizationLd,
      {
        "@type": "Service",
        "@id": `${url}#service`,
        name: t(`${service}.title`),
        description: t(`${service}.covers`),
        serviceType: SERVICE_SCHEMA_TYPE[service],
        provider: { "@id": organizationLd["@id"] },
        areaServed: { "@type": "Country", name: "United Arab Emirates" },
        url,
        ...(packages.length
          ? {
              offers: packages.map((p) => ({
                "@type": "Offer",
                name: tc(`${p.code}.name`),
                description: tc(`${p.code}.details`),
                price: p.priceAed,
                priceCurrency: "AED",
                url: `${siteUrl}/${locale}/pricing`,
              })),
            }
          : {}),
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
          { "@type": "ListItem", position: 2, name: t("breadcrumbServices"), item: `${siteUrl}/${locale}/services` },
          { "@type": "ListItem", position: 3, name: t(`${service}.title`), item: url },
        ],
      },
    ],
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(structured) }} />
      <article className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
        <nav aria-label="Breadcrumb" className="text-sm text-seedrix-black/60">
          <Link href="/services" className="hover:text-seedrix-green">
            {t("breadcrumbServices")}
          </Link>
          <span className="mx-2">/</span>
          <span>{t(`${service}.title`)}</span>
        </nav>
        <h1 className="mt-4 text-3xl font-bold text-seedrix-green sm:text-4xl">{t(`${service}.title`)}</h1>
        <p className="mt-5 text-lg leading-relaxed">{t(`${service}.summary`)}</p>

        <section className="mt-10">
          <h2 className="text-xl font-bold text-seedrix-dark-green">{t("covers")}</h2>
          <p className="mt-3 leading-relaxed">{t(`${service}.covers`)}</p>
        </section>
        <section className="mt-8">
          <h2 className="text-xl font-bold text-seedrix-dark-green">{t("who")}</h2>
          <p className="mt-3 leading-relaxed">{t(`${service}.who`)}</p>
        </section>
        <section className="mt-8">
          <h2 className="text-xl font-bold text-seedrix-dark-green">{t("delivery")}</h2>
          <p className="mt-3 leading-relaxed">{professional ? t("deliveryBodyProfessional") : t("deliveryBody")}</p>
        </section>

        <section className="mt-8">
          <h2 className="text-xl font-bold text-seedrix-dark-green">{t("priceTitle")}</h2>
          {packages.length ? (
            <ul className="mt-4 grid gap-4 sm:grid-cols-2">
              {packages.map((p) => (
                <li key={p.code}>
                  <PackageCard code={p.code} compact />
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 leading-relaxed">{t(professional ? "priceQuoteProfessional" : "priceQuote")}</p>
          )}
        </section>

        {CREDENTIAL_VERIFIED_SLUGS.includes(service) ? (
          <p className="mt-8 rounded-[12px] border border-seedrix-green/30 bg-seedrix-mint/15 p-4 text-sm font-bold leading-relaxed text-seedrix-darkest">
            {t("credentialNote")}
          </p>
        ) : null}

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

        {!professional ? (
          <section className="mt-12">
            <h2 className="text-xl font-bold text-seedrix-dark-green">{t("areasTitle")}</h2>
            <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm">
              {AREA_SLUGS.map((s) => (
                <li key={s}>
                  <Link href={`/tutors/${s}`} className="text-seedrix-green hover:underline">
                    {ta("linkLabel", { name: ta(`${s}.name`) })}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <Button asChild size="lg" className="mt-12">
          <Link href="/register">{t("registerCta")}</Link>
        </Button>
      </article>
      <InquiryForm defaultService={FORM_SERVICE_BY_SLUG[service]} />
    </>
  );
}
