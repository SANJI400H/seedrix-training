/**
 * The address people use to reach the site. Behind the proxy the app sees an internal
 * address (https://0.0.0.0:3000), so links sent to clients or to the payment provider
 * must come from NEXT_PUBLIC_SITE_URL. The request is only a fallback for local work.
 */
export function publicOrigin(request?: Request): string {
  const configured = (process.env.NEXT_PUBLIC_SITE_URL ?? "").trim().replace(/\/+$/, "");
  if (configured) return configured;
  return request ? new URL(request.url).origin : "http://localhost:3000";
}

/** The client's page for one invoice. `returned` marks a visitor coming back from the payment page. */
export function invoicePageUrl(origin: string, locale: "en" | "ar", invoiceId: string, returned = false) {
  return `${origin}/${locale}/payment/invoice/${invoiceId}${returned ? "?returned=1" : ""}`;
}
