import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { PACKAGES, formatAed } from "@/lib/packages";
import { SectionHeading } from "./section-heading";

/** Published prices as a strip of figures rather than a card grid. */
export async function PricingSnapshot() {
  const t = await getTranslations("pricingSnapshot");
  const rows = [
    { title: t("onlineTitle"), from: true, price: PACKAGES["online-english-1m"].priceAed, note: t("onlineNote") },
    { title: t("foundationTitle"), from: false, price: PACKAGES["home-foundation"].priceAed, note: t("foundationNote") },
    { title: t("followTitle"), from: false, price: PACKAGES["home-follow-up"].priceAed, note: t("followNote") },
  ];

  return (
    <section className="bg-seedrix-dark-green py-20 text-seedrix-white sm:py-28">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <SectionHeading title={t("title")} light />
          <Link
            href="/pricing"
            className="text-sm font-bold text-seedrix-mint underline decoration-seedrix-mint/50 underline-offset-[6px] hover:decoration-seedrix-mint"
          >
            {t("seeFull")}
          </Link>
        </div>
        <ul className="mt-14 grid divide-y divide-seedrix-white/15 md:grid-cols-3 md:divide-x md:divide-y-0 rtl:md:divide-x-reverse">
          {rows.map((row) => (
            <li key={row.title} className="py-8 md:px-8 md:py-0 md:first:ps-0 md:last:pe-0">
              <h3 className="text-base font-bold text-seedrix-mint">{row.title}</h3>
              <p className="mt-4 flex flex-wrap items-baseline gap-x-2">
                {row.from ? <span className="text-seedrix-white/70">{t("from")}</span> : null}
                <span className="text-sm font-bold text-seedrix-white/80">AED</span>
                <span className="text-5xl font-bold tabular-nums leading-none sm:text-6xl">{formatAed(row.price)}</span>
                <span className="text-seedrix-white/70">{t("aMonth")}</span>
              </p>
              <p className="mt-4 max-w-xs text-sm leading-relaxed text-seedrix-white/75">{row.note}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
