import type { Metadata } from "next";
import { site } from "@/lib/site";
import { ldJson, organizationLd, pageAlternates, siteUrl } from "@/lib/seo";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Faq } from "@/components/marketing/faq";
import { Hero } from "@/components/marketing/hero";
import { HowItWorks } from "@/components/marketing/how-it-works";
import { PricingSnapshot } from "@/components/marketing/pricing-snapshot";
import { ServiceCards } from "@/components/marketing/service-cards";
import { Testimonials } from "@/components/marketing/testimonials";
import { WhoWeAre } from "@/components/marketing/who-we-are";
import { WhySeedrix } from "@/components/marketing/why-seedrix";
import { InquiryForm } from "@/components/forms/inquiry-form";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "meta" });
  return { title: t("homeTitle"), description: t("homeDescription"), alternates: pageAlternates(locale, "") };
}

export default async function HomePage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);

  const tf = await getTranslations("faq");
  const tp = await getTranslations("servicesPage");
  const structured = {
    "@context": "https://schema.org",
    "@graph": [
      organizationLd,
      {
        "@type": "WebSite",
        "@id": `${siteUrl}/#website`,
        url: siteUrl,
        name: site.name,
        alternateName: ["Seedrix", "سيدركس للتعلّم"],
        publisher: { "@id": organizationLd["@id"] },
        inLanguage: ["en", "ar"],
      },
      {
        "@type": "FAQPage",
        mainEntity: [1, 2, 3, 4, 5, 6].map((n) => ({
          "@type": "Question",
          name: tf(`q${n}`),
          acceptedAnswer: { "@type": "Answer", text: tf(`a${n}`) },
        })),
      },
    ],
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(structured) }} />
      <Hero />
      <WhoWeAre />
      <ServiceCards locale={locale} />
      <ServiceCards
        locale={locale}
        group="professional"
        title={tp("professionalTitle")}
        intro={tp("professionalIntro")}
      />
      <HowItWorks />
      <PricingSnapshot />
      <WhySeedrix />
      <Testimonials />
      <InquiryForm />
      <Faq />
    </>
  );
}
