import { afterEach, describe, expect, it, vi } from "vitest";
import { readOrder } from "./ngenius";
import { amountDue, planSettlement } from "./settle-plan";

vi.mock("server-only", () => ({}));

const bill = (over: Record<string, unknown> = {}) => ({
  status: "issued",
  kind: "bill",
  student_id: "s1",
  total_aed: 1000,
  amount_paid: 0,
  ...over,
});
const website = (over: Record<string, unknown> = {}) => ({
  status: "issued",
  kind: null,
  student_id: null,
  total_aed: 1050,
  ...over,
});

describe("amountDue", () => {
  it("is the unpaid part of a part-paid bill", () => {
    expect(amountDue(bill({ status: "partial", amount_paid: 400 }))).toBe(600);
  });
  it("is zero for cancelled bills and receipts", () => {
    expect(amountDue(bill({ status: "cancelled" }))).toBe(0);
    expect(amountDue(bill({ kind: "receipt", status: "paid", amount_paid: 1000 }))).toBe(0);
  });
  it("is the total for an unpaid website invoice and zero once paid", () => {
    expect(amountDue(website())).toBe(1050);
    expect(amountDue(website({ status: "paid" }))).toBe(0);
  });
  it("avoids floating-point leftovers", () => {
    expect(amountDue(bill({ total_aed: "100.30", amount_paid: "100.10" }))).toBe(0.2);
  });
});

describe("planSettlement", () => {
  it("posts a bill payment to the ledger with the captured amount", () => {
    expect(planSettlement(bill({ amount_paid: 400, status: "partial" }), 600)).toEqual({
      action: "ledger",
      amount: 600,
      overpaid: false,
    });
  });
  it("flags a bill payment above what was due", () => {
    expect(planSettlement(bill({ amount_paid: 400, status: "partial" }), 1000)).toMatchObject({
      action: "ledger",
      overpaid: true,
    });
  });
  it("refuses cancelled bills, receipts and bills without an amount", () => {
    expect(planSettlement(bill({ status: "cancelled" }), 1000).action).toBe("reject");
    expect(planSettlement(bill({ kind: "receipt" }), 1000).action).toBe("reject");
    expect(planSettlement(bill(), null).action).toBe("reject");
    expect(planSettlement(bill({ student_id: null }), 1000).action).toBe("reject");
  });
  it("marks a website invoice paid only when the full total arrived", () => {
    expect(planSettlement(website(), 1050)).toEqual({ action: "website", amount: 1050 });
    expect(planSettlement(website(), 100).action).toBe("reject");
    expect(planSettlement(website({ status: "paid" }), 1050).action).toBe("already_paid");
  });
});

describe("readOrder (N-Genius order fetched from the API)", () => {
  const order = (state: string, value = 105000, name = "VISA") => ({
    reference: "abc-123",
    merchantDefinedData: { invoiceId: "inv-1" },
    amount: { currencyCode: "AED", value },
    _embedded: { payment: [{ state, paymentMethod: { name }, amount: { currencyCode: "AED", value } }] },
  });

  it("reads a captured card payment and its amount", () => {
    expect(readOrder(order("CAPTURED"))).toEqual({
      providerRef: "abc-123",
      invoiceId: "inv-1",
      status: "paid",
      method: "card",
      amountAed: 1050,
    });
  });
  it("accepts PURCHASED and recognises Tabby / Tamara", () => {
    expect(readOrder(order("PURCHASED", 5000, "TABBY"))).toMatchObject({ status: "paid", method: "tabby", amountAed: 50 });
    expect(readOrder(order("CAPTURED", 5000, "Tamara")).method).toBe("tamara");
  });
  it("ignores orders that are not paid", () => {
    for (const s of ["STARTED", "AUTHORISED", "FAILED", "REVERSED"]) {
      expect(readOrder(order(s)).status).toBe("ignored");
    }
  });
  it("ignores a payment in another currency", () => {
    const o = order("CAPTURED");
    o._embedded.payment[0].amount.currencyCode = "USD";
    o.amount.currencyCode = "USD";
    expect(readOrder(o).status).toBe("ignored");
  });
});

describe("paymentProvider", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("refuses test mode in production unless explicitly allowed", async () => {
    const { paymentProvider } = await import("./provider");
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("PAYMENT_PROVIDER", "");
    expect(paymentProvider()).toBeNull();
    vi.stubEnv("PAYMENT_PROVIDER", "mock");
    expect(paymentProvider()).toBeNull();
    vi.stubEnv("ALLOW_MOCK_PAYMENTS", "true");
    expect(paymentProvider()).toBe("mock");
  });
  it("uses N-Genius when set and refuses unknown values", async () => {
    const { paymentProvider } = await import("./provider");
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("PAYMENT_PROVIDER", "ngenius");
    expect(paymentProvider()).toBe("ngenius");
    vi.stubEnv("PAYMENT_PROVIDER", "stripe");
    expect(paymentProvider()).toBeNull();
  });
  it("defaults to test mode in development", async () => {
    const { paymentProvider } = await import("./provider");
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("PAYMENT_PROVIDER", "");
    expect(paymentProvider()).toBe("mock");
  });
});

describe("published prices", () => {
  it("charges exactly the listed price, carving VAT out only when VAT is on", async () => {
    const { publishedPriceToInvoice, PACKAGES, SELF_SERVE_CODES } = await import("../packages");
    expect(publishedPriceToInvoice(1200, null)).toEqual({ amountAed: 1200, vatAed: 0, totalAed: 1200 });
    expect(publishedPriceToInvoice(1050, 5)).toEqual({ amountAed: 1000, vatAed: 50, totalAed: 1050 });
    // the three month package is off sale, and still readable for old invoices
    expect(SELF_SERVE_CODES).not.toContain("online-language-3m");
    expect(PACKAGES["online-language-3m"].priceAed).toBe(3000);
    expect(SELF_SERVE_CODES.every((c) => PACKAGES[c].group === "online")).toBe(true);
  });
});
