"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { PaymentMethod } from "@/lib/payments/provider";

/** The browser sends only the invoice and the method: the server works out the amount. */
export function InvoicePay({
  invoiceId,
  locale,
  methods,
  amount,
}: {
  invoiceId: string;
  locale: string;
  methods: PaymentMethod[];
  /** Formatted amount due, for display only. */
  amount: string;
}) {
  const t = useTranslations("paymentPage");
  const [method, setMethod] = useState<PaymentMethod>(methods[0]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function pay() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/payments/invoice-pay", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ invoiceId, method, locale }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.redirectUrl) {
        window.location.href = json.redirectUrl;
        return;
      }
      setError(json.error === "already_paid" ? t("alreadyPaid") : json.error === "not_payable" ? t("notPayable") : t("payError"));
    } catch {
      setError(t("payError"));
    }
    setBusy(false);
  }

  return (
    <div className="mt-4 space-y-4">
      <fieldset>
        <legend className="sr-only">{t("chooseMethod")}</legend>
        <div className="flex flex-wrap gap-3">
          {methods.map((value) => (
            <label key={value} className="inline-flex min-h-11 items-center gap-2 text-sm font-bold">
              <input
                type="radio"
                name="method"
                checked={method === value}
                onChange={() => setMethod(value)}
                className="accent-seedrix-green"
              />
              {t(value)}
            </label>
          ))}
        </div>
      </fieldset>
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
      <Button type="button" onClick={pay} disabled={busy} className="w-full">
        {t("payAmount", { amount })}
      </Button>
    </div>
  );
}
