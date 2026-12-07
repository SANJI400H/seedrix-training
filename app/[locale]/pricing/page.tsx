import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { PackageCard } from "@/components/marketing/package-card";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { PACKAGE_CODES, PACKAGES } from "@/lib/packages";
import { ldJson, organizationLd, pageAlternates, siteUrl } from "@/lib/seo";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "meta" });
  return { title: t("pricingTitle"), description: t("pricingDescription"), alternates: pageAlternates(locale, "/pricing") };
}

export default async function PricingPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("pricingPage");
  const tc = await getTranslations("catalog");

  const online = PACKAGE_CODES.filter((c) => PACKAGES[c].group === "online");
  const home = PACKAGE_CODES.filter((c) => PACKAGES[c].group === "home");

  const structured = {
    "@context": "https://schema.org",
    "@graph": [
      organizationLd,
      {
        "@type": "OfferCatalog",
        name: t("title"),
        url: `${siteUrl}/${locale}/pricing`,
        itemListElement: PACKAGE_CODES.map((c) => ({
          "@type": "Offer",
          name: tc(`${c}.name`),
          description: tc(`${c}.details`),
          price: PACKAGES[c].priceAed,
          priceCurrency: "AED",
          seller: { "@id": organizationLd["@id"] },
        })),
      },
    ],
  };

  return (
    <article className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(structured) }} />
      <h1 className="text-3xl font-bold text-seedrix-green sm:text-4xl">{t("title")}</h1>
      <p className="mt-4 max-w-3xl leading-relaxed">{t("intro")}</p>

      <section className="mt-12">
        <h2 className="text-2xl font-bold text-seedrix-dark-green">{t("onlineTitle")}</h2>
        <p className="mt-2 max-w-3xl text-seedrix-black/75">{t("onlineBody")}</p>
        <ul className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {online.map((c) => (
            <li key={c}>
              <PackageCard code={c} />
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-14">
        <h2 className="text-2xl font-bold text-seedrix-dark-green">{t("homeTitle")}</h2>
        <p className="mt-2 max-w-3xl text-seedrix-black/75">{t("homeBody")}</p>
        <ul className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {home.map((c) => (
            <li key={c}>
              <PackageCard code={c} />
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-14 rounded-[12px] border border-seedrix-green/25 bg-seedrix-mint/10 p-6">
        <h2 className="text-lg font-bold text-seedrix-dark-green">{t("customTitle")}</h2>
        <p className="mt-2 leading-relaxed">{t("customBody")}</p>
        <Button asChild className="mt-5">
          <Link href="/register">{t("customCta")}</Link>
        </Button>
      </section>

      <p className="mt-6 text-sm text-seedrix-black/70">{t("vatNote")}</p>

      <section className="mt-12">
        <h2 className="text-xl font-bold text-seedrix-green">{t("methodsTitle")}</h2>
        <ul className="mt-4 flex flex-wrap gap-2">
          {[t("card"), t("bank"), t("tabby"), t("tamara"), t("payFull")].map((method) => (
            <li key={method} className="rounded-[8px] border border-seedrix-darkest/15 px-3 py-2 text-sm font-bold">
              {method}
            </li>
          ))}
        </ul>
        <p className="mt-4 font-bold text-seedrix-darkest">{t("noCash")}</p>
      </section>
    </article>
  );
}
