import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { AREA_SLUGS } from "@/lib/areas";
import { pageAlternates } from "@/lib/seo";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "areas" });
  return {
    title: t("hubMetaTitle"),
    description: t("hubMetaDescription"),
    alternates: pageAlternates(locale, "/tutors"),
  };
}

export default async function TutorsHubPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("areas");

  return (
    <article className="mx-auto max-w-4xl px-4 py-14 sm:px-6">
      <h1 className="text-3xl font-bold text-seedrix-green sm:text-4xl">{t("hubH1")}</h1>
      <p className="mt-5 text-lg leading-relaxed">{t("hubIntro")}</p>
      <ul className="mt-10 grid gap-4 sm:grid-cols-2">
        {AREA_SLUGS.map((s) => (
          <li key={s}>
            <Link
              href={`/tutors/${s}`}
              className="block h-full rounded-[12px] border border-seedrix-darkest/10 p-5 transition-colors hover:border-seedrix-green/40"
            >
              <h2 className="text-lg font-bold text-seedrix-dark-green">{t("linkLabel", { name: t(`${s}.name`) })}</h2>
              <p className="mt-2 text-sm leading-relaxed text-seedrix-black/75">{t(`${s}.areas`)}</p>
            </Link>
          </li>
        ))}
      </ul>
    </article>
  );
}
