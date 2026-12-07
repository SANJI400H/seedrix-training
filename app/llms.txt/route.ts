import { getTranslations } from "next-intl/server";
import { AREA_SLUGS } from "@/lib/areas";
import { PACKAGE_CODES, PACKAGES, formatAed } from "@/lib/packages";
import { siteUrl } from "@/lib/seo";
import { SERVICE_SLUGS } from "@/lib/services";
import { site } from "@/lib/site";

export const dynamic = "force-static";

/**
 * /llms.txt: a plain summary of what Seedrix does, for AI assistants and AI search
 * (ChatGPT, Perplexity, Claude, Gemini). Built from the same copy and prices as the site.
 */
export async function GET() {
  const t = await getTranslations({ locale: "en", namespace: "llms" });
  const ts = await getTranslations({ locale: "en", namespace: "serviceDetail" });
  const tc = await getTranslations({ locale: "en", namespace: "catalog" });
  const ta = await getTranslations({ locale: "en", namespace: "areas" });

  const lines = [
    `# ${site.name}`,
    "",
    `> ${t("summary")}`,
    "",
    t("model"),
    "",
    "## Services",
    ...SERVICE_SLUGS.map((s) => `- [${ts(`${s}.title`)}](${siteUrl}/en/services/${s}): ${ts(`${s}.summary`)}`),
    "",
    "## Prices (AED, what the customer pays)",
    ...PACKAGE_CODES.map(
      (c) => `- ${tc(`${c}.name`)}: AED ${formatAed(PACKAGES[c].priceAed)} — ${tc(`${c}.details`)}`,
    ),
    `- ${t("customPrices")}`,
    `- Full price list: ${siteUrl}/en/pricing`,
    "",
    "## Areas served",
    ...AREA_SLUGS.map((a) => `- [${ta("linkLabel", { name: ta(`${a}.name`) })}](${siteUrl}/en/tutors/${a}): ${ta(`${a}.areas`)}`),
    "",
    "## Facts",
    `- ${t("factTutors")}`,
    `- ${t("factResponse")}`,
    `- ${t("factPayment")}`,
    `- ${t("factLanguages")}`,
    `- Operator: ${site.legalName}, licence ${site.licenseNo}, ${site.licenseAuthority}`,
    "",
    "## Contact",
    `- Register: ${siteUrl}/en/register`,
    `- WhatsApp / phone: ${site.phoneDisplay}`,
    `- Email: ${site.email}`,
    `- Arabic site: ${siteUrl}/ar`,
    "",
  ];

  return new Response(lines.join("\n"), {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
