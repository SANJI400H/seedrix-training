import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { OnboardingForm } from "@/components/onboarding/onboarding-form";

export const metadata: Metadata = {
  title: "Onboarding form | Seedrix Learning",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function OnboardingPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <article className="mx-auto max-w-2xl px-4 py-10 sm:px-6">
      <OnboardingForm locale={locale === "ar" ? "ar" : "en"} />
    </article>
  );
}
