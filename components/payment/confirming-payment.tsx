"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

const EVERY_MS = 5_000;
const MAX_TRIES = 24; // two minutes

/** Shown after the payment page until the webhook has recorded the money. */
export function ConfirmingPayment({ retryHref }: { retryHref: string }) {
  const t = useTranslations("paymentPage");
  const router = useRouter();
  const [tries, setTries] = useState(0);
  const waiting = tries < MAX_TRIES;

  useEffect(() => {
    if (!waiting) return;
    const id = setTimeout(() => {
      router.refresh();
      setTries((n) => n + 1);
    }, EVERY_MS);
    return () => clearTimeout(id);
  }, [tries, waiting, router]);

  return (
    <div role="status" className="mt-6 rounded-[12px] border border-amber-300 bg-amber-50 p-5 text-amber-950">
      <h2 className="text-lg font-bold">{t("confirmingTitle")}</h2>
      <p className="mt-2 text-sm">{waiting ? t("confirmingBody") : t("confirmingSlow")}</p>
      <a href={retryHref} className="mt-3 inline-block text-sm font-bold underline underline-offset-4">
        {t("confirmingRetry")}
      </a>
    </div>
  );
}
