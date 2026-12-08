import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { OFFER_CARDS, PROFESSIONAL_CARDS } from "@/lib/services";
import { SectionHeading } from "./section-heading";

/** Services as a typographic index: one row per service, a wash sweeps in on hover. */
export async function ServiceCards({
  group = "family",
  title,
  intro,
}: {
  locale?: string;
  group?: "family" | "professional";
  title?: string;
  intro?: string;
}) {
  const t = await getTranslations("offer");
  const dark = group === "professional";
  const cards = dark ? PROFESSIONAL_CARDS : OFFER_CARDS;

  return (
    <section className={dark ? "bg-seedrix-darkest py-20 text-seedrix-white sm:py-28" : "py-20 sm:py-28"}>
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHeading title={title ?? t("title")} intro={intro} light={dark} />
        <ul className={`mt-12 border-t ${dark ? "border-seedrix-white/15" : "border-seedrix-darkest/15"}`}>
          {cards.map((card) => (
            <li key={card.slug} className={`border-b ${dark ? "border-seedrix-white/15" : "border-seedrix-darkest/15"}`}>
              <Link
                href={`/services/${card.slug}`}
                className={`index-row group relative grid gap-2 py-7 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)_auto] md:items-baseline md:gap-10 ${dark ? "index-row-dark" : ""}`}
              >
                <h3 className={`relative text-2xl font-bold sm:text-3xl ${dark ? "text-seedrix-white" : "text-seedrix-dark-green"}`}>
                  {t(card.titleKey)}
                </h3>
                <p className={`relative max-w-xl leading-relaxed ${dark ? "text-seedrix-white/70" : "text-seedrix-black/70"}`}>
                  {t(card.bodyKey)}
                </p>
                <span className={`relative text-sm font-bold underline-offset-4 group-hover:underline ${dark ? "text-seedrix-mint" : "text-seedrix-green"}`}>
                  {t("learnMore")}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
