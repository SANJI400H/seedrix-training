import type { PaymentGateway, PaymentMethod } from "./provider";

export class MockGateway implements PaymentGateway {
  async createCheckout(input: {
    invoiceNumber: string;
    invoiceId: string;
    method: PaymentMethod;
    successUrl: string;
  }) {
    const origin = new URL(input.successUrl).origin;
    const url = new URL("/api/payments/webhook", origin);
    url.searchParams.set("invoice", input.invoiceId);
    // unique per checkout, like a real provider order reference
    const ref = `mock_${input.invoiceNumber}_${Date.now().toString(36)}`;
    url.searchParams.set("ref", ref);
    url.searchParams.set("method", input.method);
    return {
      redirectUrl: url.toString(),
      providerRef: ref,
    };
  }

  async parseWebhook() {
    return {
      providerRef: "",
      invoiceId: "",
      status: "ignored" as const,
      method: "unknown" as const,
      amountAed: null,
    };
  }
}
