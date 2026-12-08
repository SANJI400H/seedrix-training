import { getLocale, getTranslations } from "next-intl/server";
import Image from "next/image";
import { Fragment } from "react";
import { whatsappUrl } from "@/lib/site";
import { EMIRATE_VALUES, SERVICE_VALUES } from "@/lib/validation";

/**
 * The opening shot: the film plays behind a letterbox that opens on load, the
 * headline rises word by word, and the "I'm looking for…" sentence is a real
 * GET form, so it works before (and without) any JavaScript.
 */
export async function Hero() {
  const t = await getTranslations("hero");
  const tf = await getTranslations("form");
  const locale = await getLocale();
  const words = t("headline").split(" ");
  const services = SERVICE_VALUES.filter((v) => v !== "not-sure");

  return (
    <section className="hero relative isolate flex min-h-[min(100svh,56rem)] items-end overflow-hidden bg-seedrix-darkest">
      <div className="hero-media absolute inset-0" aria-hidden="true">
        <video
          className="hero-video absolute inset-0 size-full object-cover"
          autoPlay
          muted
          loop
          playsInline
          preload="metadata"
          poster="/brand/hero-poster.jpg"
        >
          <source src="/brand/hero.mp4" type="video/mp4" />
        </video>
        <Image
          src="/brand/hero-poster.jpg"
          alt=""
          fill
          priority
          sizes="100vw"
          className="hero-poster object-cover"
        />
      </div>
      <div aria-hidden className="hero-shade pointer-events-none absolute inset-0" />
      <div aria-hidden className="letterbox letterbox-top" />
      <div aria-hidden className="letterbox letterbox-bottom" />

      <div className="relative z-10 mx-auto w-full max-w-6xl px-4 pb-14 pt-24 sm:px-6 sm:pb-20 lg:pb-24">
        <h1 className="hero-title max-w-4xl text-[2.6rem] font-bold leading-[1.05] text-seedrix-white sm:text-6xl lg:text-7xl">
          {words.map((w, i) => (
            <Fragment key={i}>
              <span className="word">
                <span style={{ ["--i" as string]: i }}>{w}</span>
              </span>{" "}
            </Fragment>
          ))}
        </h1>
        <p className="hero-sub mt-6 max-w-2xl text-base leading-relaxed text-seedrix-white/85 sm:text-lg">
          {t("subheadline")}
        </p>

        <form
          action={`/${locale}/register#register`}
          method="get"
          aria-label={t("matchLabel")}
          className="matcher hero-sub mt-10 max-w-4xl"
        >
          <p className="text-xl leading-[2.2] text-seedrix-white sm:text-2xl lg:text-[1.75rem]">
            <span>{t("matchLead")} </span>
            <label className="sr-only" htmlFor="m-service">{t("matchService")}</label>
            <select id="m-service" name="service" required defaultValue="" className="pick">
              <option value="" disabled>
                {t("matchServicePlaceholder")}
              </option>
              {services.map((v) => (
                <option key={v} value={v}>
                  {tf(`services.${v}`)}
                </option>
              ))}
            </select>
            <span> {t("matchIn")} </span>
            <label className="sr-only" htmlFor="m-emirate">{t("matchEmirate")}</label>
            <select id="m-emirate" name="emirate" defaultValue="dubai" className="pick">
              {EMIRATE_VALUES.map((v) => (
                <option key={v} value={v}>
                  {tf(`emirates.${v}`)}
                </option>
              ))}
            </select>
            <span>{locale === "ar" ? "، " : ", "}</span>
            <label className="sr-only" htmlFor="m-mode">{t("matchMode")}</label>
            <select id="m-mode" name="mode" defaultValue="home" className="pick">
              <option value="home">{t("modeHome")}</option>
              <option value="online">{t("modeOnline")}</option>
              <option value="either">{t("modeEither")}</option>
            </select>
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-4">
            <button
              type="submit"
              className="inline-flex min-h-12 items-center rounded-full bg-seedrix-mint px-7 text-base font-bold text-seedrix-darkest transition-colors hover:bg-seedrix-white"
            >
              {t("matchSubmit")}
            </button>
            <a
              href={whatsappUrl()}
              target="_blank"
              rel="noreferrer"
              className="text-sm font-bold text-seedrix-white/85 underline decoration-seedrix-mint/60 underline-offset-[6px] hover:text-seedrix-white"
            >
              {t("matchOr")}
            </a>
          </div>
          <p className="mt-5 text-sm text-seedrix-white/60">{t("trust")}</p>
        </form>
        <p className="sr-only">{t("videoAria")}</p>
      </div>
    </section>
  );
}
