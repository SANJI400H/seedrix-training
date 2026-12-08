import { getTranslations } from "next-intl/server";

export async function WhoWeAre() {
  const t = await getTranslations("who");
  const facts = [t("badgeEmirates"), t("badgeDelivery"), t("badgePayment")];

  return (
    <section className="mx-auto max-w-6xl px-4 pb-4 pt-20 sm:px-6 sm:pb-6 sm:pt-28">
      <h2 className="sr-only">{t("title")}</h2>
      <p className="max-w-4xl text-2xl leading-snug text-seedrix-darkest sm:text-[2rem] sm:leading-[1.35]">
        {t("body")}
      </p>
      <ul className="mt-12 grid gap-6 border-t border-seedrix-darkest/15 pt-8 sm:grid-cols-3">
        {facts.map((f) => (
          <li key={f} className="flex items-center gap-3 text-base font-bold text-seedrix-dark-green">
            <span aria-hidden className="size-2.5 shrink-0 rounded-full bg-seedrix-mint" />
            {f}
          </li>
        ))}
      </ul>
    </section>
  );
}
