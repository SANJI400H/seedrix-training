import { getTranslations } from "next-intl/server";
import { SectionHeading } from "./section-heading";

/** Four real steps on a rail; the rail fills as the section scrolls into view. */
export async function HowItWorks() {
  const t = await getTranslations("how");
  const steps = [1, 2, 3, 4].map((n) => ({ title: t(`step${n}Title`), body: t(`step${n}Body`) }));

  return (
    <section className="bg-seedrix-mist py-20 sm:py-28">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHeading title={t("title")} />
        <div className="steps relative mt-14">
          <div aria-hidden className="rail absolute hidden md:block">
            <span className="rail-fill" />
          </div>
          <ol className="grid gap-10 md:grid-cols-4 md:gap-8">
            {steps.map((step, i) => (
              <li key={step.title} className="relative flex gap-5 md:block">
                <span className="relative z-10 flex size-11 shrink-0 items-center justify-center rounded-full bg-seedrix-darkest text-base font-bold text-seedrix-mint">
                  {i + 1}
                </span>
                <div className="md:mt-6">
                  <h3 className="text-lg font-bold text-seedrix-darkest">{step.title}</h3>
                  <p className="mt-2 leading-relaxed text-seedrix-black/70">{step.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
