import { timingSafeEqual } from "node:crypto";
import type { PaymentGateway, PaymentMethod, WebhookEvent } from "./provider";

/**
 * `merchantAttributes.offerOnly` limits the N-Genius payment page to the listed methods.
 * Upper case, and N-Genius refuses the order if the method is not set up on the outlet.
 * https://docs.ngenius-payments.com/reference/selective-payment-method-on-hosted-paypage
 *
 * TABBY is in that documented list. TAMARA is NOT (checked December 2026): confirm the
 * value with Network International before setting PAYMENT_TAMARA_ENABLED=true.
 * Card sends no limit, so the page shows whatever the outlet has, including wallets.
 */
const OFFER_ONLY: Record<PaymentMethod, string | undefined> = {
  card: undefined,
  tabby: "TABBY",
  tamara: "TAMARA",
};

export type CheckoutInput = Parameters<PaymentGateway["createCheckout"]>[0];

/** The create-order request body. Pure, so it is unit-tested. */
export function buildOrder(input: CheckoutInput) {
  // firstName and lastName are both required when billingAddress is sent
  const [firstName, ...rest] = input.customerName.trim().split(/\s+/);
  const offerOnly = OFFER_ONLY[input.method];
  return {
    action: "SALE",
    amount: { currencyCode: "AED", value: Math.round(input.amountAed * 100) },
    merchantAttributes: {
      redirectUrl: input.successUrl,
      cancelUrl: input.cancelUrl,
      skipConfirmationPage: true,
      ...(offerOnly ? { offerOnly } : {}),
    },
    emailAddress: input.customerEmail,
    billingAddress: { firstName, lastName: rest.join(" ") || firstName },
    merchantOrderReference: input.invoiceNumber,
    merchantDefinedData: { invoiceId: input.invoiceId },
  };
}

/**
 * Network International N-Genius Online (hosted payment page).
 * Docs: https://docs.ngenius-payments.com
 */
export class NGeniusGateway implements PaymentGateway {
  private base() {
    return (
      process.env.NGENIUS_API_BASE ??
      "https://api-gateway.sandbox.ngenius-payments.com"
    );
  }

  private async accessToken() {
    const key = process.env.NGENIUS_API_KEY;
    if (!key) throw new Error("NGENIUS_API_KEY missing");
    const res = await fetch(`${this.base()}/identity/auth/access-token`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${key}`,
        "Content-Type": "application/vnd.ni-identity.v1+json",
      },
    });
    if (!res.ok) throw new Error(`N-Genius auth failed (${res.status})`);
    const json = (await res.json()) as { access_token: string };
    return json.access_token;
  }

  async createCheckout(input: CheckoutInput) {
    const token = await this.accessToken();
    const outlet = process.env.NGENIUS_OUTLET_ID;
    if (!outlet) throw new Error("NGENIUS_OUTLET_ID missing");

    const res = await fetch(
      `${this.base()}/transactions/outlets/${outlet}/orders`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/vnd.ni-payment.v2+json",
          Accept: "application/vnd.ni-payment.v2+json",
        },
        body: JSON.stringify(buildOrder(input)),
      },
    );

    if (!res.ok) {
      const text = await res.text();
      throw new Error(`N-Genius order failed: ${text}`);
    }

    const json = (await res.json()) as {
      reference: string;
      _links?: { payment?: { href: string } };
    };
    const redirectUrl = json._links?.payment?.href;
    if (!redirectUrl) throw new Error("N-Genius did not return a payment URL");
    return { redirectUrl, providerRef: json.reference };
  }

  /** Reads the order straight from N-Genius, so nothing in a webhook body is trusted. */
  private async fetchOrder(reference: string): Promise<NGeniusOrder> {
    const token = await this.accessToken();
    const outlet = process.env.NGENIUS_OUTLET_ID;
    if (!outlet) throw new Error("NGENIUS_OUTLET_ID missing");
    const res = await fetch(
      `${this.base()}/transactions/outlets/${outlet}/orders/${encodeURIComponent(reference)}`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/vnd.ni-payment.v2+json",
        },
        cache: "no-store",
      },
    );
    if (!res.ok) throw new Error(`N-Genius order lookup failed (${res.status})`);
    return (await res.json()) as NGeniusOrder;
  }

  async parseWebhook(rawBody: string, headers: Headers): Promise<WebhookEvent> {
    const secret = process.env.NGENIUS_WEBHOOK_SECRET;
    if (!secret) {
      throw new WebhookRejectedError("NGENIUS_WEBHOOK_SECRET is not set", 503);
    }
    if (!safeEqual(headers.get("x-ngenius-webhook-secret") ?? "", secret)) {
      throw new WebhookRejectedError("Invalid N-Genius webhook secret", 401);
    }

    let body: { order?: { reference?: string } };
    try {
      body = JSON.parse(rawBody);
    } catch {
      throw new WebhookRejectedError("Webhook body is not JSON", 400);
    }
    const reference = body.order?.reference;
    if (!reference || !/^[A-Za-z0-9-]{1,80}$/.test(reference)) {
      return { providerRef: "", invoiceId: "", status: "ignored", method: "unknown", amountAed: null };
    }

    return readOrder(await this.fetchOrder(reference));
  }
}

export class WebhookRejectedError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

function safeEqual(a: string, b: string) {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

export type NGeniusOrder = {
  reference?: string;
  merchantDefinedData?: { invoiceId?: string };
  amount?: { currencyCode?: string; value?: number };
  _embedded?: {
    payment?: Array<{
      state?: string;
      paymentMethod?: { name?: string };
      amount?: { currencyCode?: string; value?: number };
    }>;
  };
};

/** Paid states for SALE (CAPTURED) and PURCHASE (PURCHASED) orders. */
const PAID_STATES = new Set(["CAPTURED", "PURCHASED"]);

/** Turns an order fetched from N-Genius into a webhook event. Pure, so it is unit-tested. */
export function readOrder(order: NGeniusOrder): WebhookEvent {
  const payment = order._embedded?.payment?.find((p) =>
    PAID_STATES.has((p.state ?? "").toUpperCase()),
  );
  const methodName = (
    payment?.paymentMethod?.name ??
    order._embedded?.payment?.[0]?.paymentMethod?.name ??
    ""
  ).toLowerCase();
  const method: PaymentMethod | "unknown" = methodName.includes("tabby")
    ? "tabby"
    : methodName.includes("tamara")
      ? "tamara"
      : methodName
        ? "card"
        : "unknown";
  const money = payment?.amount ?? order.amount;
  const amountAed =
    money && (money.currencyCode ?? "AED").toUpperCase() === "AED" && typeof money.value === "number"
      ? Math.round(money.value) / 100
      : null;

  return {
    providerRef: order.reference ?? "",
    invoiceId: order.merchantDefinedData?.invoiceId ?? "",
    status: payment && amountAed != null ? "paid" : "ignored",
    method,
    amountAed,
  };
}
