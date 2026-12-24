"use client";

import { useState } from "react";
import { emailInvoiceAction, logLinkCopied, whatsappInvoiceAction } from "@/app/admin/actions/invoices";
import { ActionForm } from "@/components/portal/action-form";
import { CopyLink } from "@/components/portal/copy-link";
import { Field, inputCls } from "@/components/portal/ui";
import type { MessageLocale } from "@/lib/invoices/message";

/** WhatsApp, email and copy for one invoice. Every use is logged in invoice_sends. */
export function SendInvoice({
  invoiceId,
  phone,
  email,
  links,
  defaultLocale,
  linkLabel,
}: {
  invoiceId: string;
  phone: string;
  email: string;
  links: Record<MessageLocale, string>;
  defaultLocale: MessageLocale;
  linkLabel: string;
}) {
  const [locale, setLocale] = useState<MessageLocale>(defaultLocale);
  return (
    <div className="flex flex-col gap-4">
      <Field label="Message language">
        <select className={inputCls} value={locale} onChange={(e) => setLocale(e.target.value as MessageLocale)}>
          <option value="en">English</option>
          <option value="ar">Arabic</option>
        </select>
      </Field>
      <form action={whatsappInvoiceAction.bind(null, invoiceId)} className="flex flex-wrap items-end gap-2">
        <input type="hidden" name="locale" value={locale} />
        <Field label="WhatsApp number" className="min-w-0 flex-1">
          <input className={inputCls} name="phone" defaultValue={phone} inputMode="tel" required />
        </Field>
        <button type="submit" className="h-11 rounded-[8px] bg-[#25D366] px-4 text-sm font-bold text-seedrix-darkest md:h-10">
          Send on WhatsApp
        </button>
      </form>
      <ActionForm action={emailInvoiceAction.bind(null, invoiceId)} submitLabel="Send by email" submitVariant="outline">
        <input type="hidden" name="locale" value={locale} />
        <Field label="Client email">
          <input className={inputCls} name="to" type="email" defaultValue={email} required />
        </Field>
      </ActionForm>
      <div>
        <div className="mb-1 text-xs font-bold text-seedrix-darkest/80">{linkLabel}</div>
        <CopyLink key={locale} url={links[locale]} onCopy={logLinkCopied.bind(null, invoiceId)} />
      </div>
    </div>
  );
}
