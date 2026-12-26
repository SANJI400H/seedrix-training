import type { Metadata } from "next";
import { site } from "@/lib/site";

export const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://seedrixlearning.ae").replace(/\/$/, "");

/**
 * Canonical URL plus hreflang links for one page, so Google indexes the English
 * and Arabic versions as translations of each other instead of duplicates.
 * `path` is the part after the locale, e.g. "/services" ("" for the home page).
 */
export function pageAlternates(locale: string, path: string): Metadata["alternates"] {
  return {
    canonical: `/${locale}${path}`,
    languages: {
      en: `/en${path}`,
      ar: `/ar${path}`,
      "x-default": `/en${path}`,
    },
  };
}

/** The picture shown when a page is shared on WhatsApp, Instagram, X or LinkedIn. */
export const shareImage = (locale: string) => ({
  url: `/brand/share-${locale === "ar" ? "ar" : "en"}.jpg`,
  width: 1200,
  height: 630,
  alt: locale === "ar" ? "سيدركس للتعلّم" : site.name,
});

export const organizationLd = {
  "@type": "Organization",
  "@id": `${siteUrl}/#organization`,
  name: site.name,
  alternateName: ["Seedrix", "سيدركس للتعلّم", "seedrixlearning.ae"],
  legalName: site.legalName,
  url: siteUrl,
  logo: `${siteUrl}/brand/seedrix_logo_black.png`,
  email: site.email,
  telephone: site.phoneTel,
  address: {
    "@type": "PostalAddress",
    addressLocality: "Sharjah",
    addressCountry: "AE",
  },
  areaServed: { "@type": "Country", name: "United Arab Emirates" },
  contactPoint: [
    {
      "@type": "ContactPoint",
      contactType: "customer service",
      telephone: site.phoneTel,
      email: site.email,
      areaServed: "AE",
      availableLanguage: ["English", "Arabic"],
    },
  ],
  ...(site.instagram || site.linkedin ? { sameAs: [site.instagram, site.linkedin].filter(Boolean) } : {}),
};

/** Serialises JSON-LD safely for a <script> tag. */
export function ldJson(data: unknown) {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
