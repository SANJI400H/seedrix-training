import "server-only";

export type PaymentMethod = "card" | "tabby" | "tamara";

export type CheckoutSession = {
  redirectUrl: string;
  providerRef: string;
};

export type WebhookEvent = {
  providerRef: string;
  invoiceId: string;
  status: "paid" | "failed" | "ignored";
  method: PaymentMethod | "unknown";
  /** Amount actually captured, read back from the provider (never from the request body). */
  amountAed: number | null;
};

export interface PaymentGateway {
  createCheckout(input: {
    amountAed: number;
    invoiceNumber: string;
    invoiceId: string;
    method: PaymentMethod;
    customerEmail: string;
    customerName: string;
    successUrl: string;
    cancelUrl: string;
  }): Promise<CheckoutSession>;
  parseWebhook(rawBody: string, headers: Headers): Promise<WebhookEvent>;
}

export type ProviderName = "mock" | "ngenius";

export class PaymentsUnavailableError extends Error {}

/**
 * Which payment provider is active.
 *
 * Test mode ("mock") marks invoices paid without taking money, so it is refused
 * in production unless ALLOW_MOCK_PAYMENTS=true is set on purpose (e.g. a staging box).
 * An unknown value is refused too, so a typo never falls back to test mode.
 */
export function paymentProvider(): ProviderName | null {
  const raw = (process.env.PAYMENT_PROVIDER ?? "").trim().toLowerCase();
  const production = process.env.NODE_ENV === "production";
  if (raw === "ngenius") return "ngenius";
  if (raw === "mock" || raw === "") {
    if (production && process.env.ALLOW_MOCK_PAYMENTS !== "true") return null;
    return "mock";
  }
  return null;
}

export function getPaymentGateway(): PaymentGateway {
  const provider = paymentProvider();
  if (provider === "ngenius") {
    // Loaded lazily so mock mode does not require credentials.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { NGeniusGateway } = require("./ngenius") as typeof import("./ngenius");
    return new NGeniusGateway();
  }
  if (provider === "mock") {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { MockGateway } = require("./mock") as typeof import("./mock");
    return new MockGateway();
  }
  throw new PaymentsUnavailableError(
    "Online payments are not configured (set PAYMENT_PROVIDER=ngenius)",
  );
}
