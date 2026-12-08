import { getTranslations } from "next-intl/server";
import { SectionHeading } from "./section-heading";

export async function WhySeedrix() {
  const t = await getTranslations("why");
  const items = (["vetted", "flex", "price", "pay"] as const).map((k) => ({
    title: t(`${k}Title`),
    body: t(`${k}Body`),
  }));

  return (
    <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6 sm:py-28">
      <div className="grid gap-12 lg:grid-cols-[minmax(0,4fr)_minmax(0,7fr)]">
        <SectionHeading title={t("title")} />
        <dl className="grid gap-x-10 gap-y-10 sm:grid-cols-2">
          {items.map((item) => (
            <div key={item.title} className="border-t-2 border-seedrix-green pt-5">
              <dt className="text-lg font-bold text-seedrix-darkest">{item.title}</dt>
              <dd className="mt-2 leading-relaxed text-seedrix-black/70">{item.body}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
