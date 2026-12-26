import { afterEach, describe, expect, it, vi } from "vitest";
import ar from "../../messages/ar.json";
import en from "../../messages/en.json";
import { clientLocale, invoiceEmail, invoiceMessageText, whatsappUrlFor, type MessageT } from "../invoices/message";
import { suggestTeacherShare, unitsFromText } from "../ledger/share";
import { invoicePageUrl, publicOrigin } from "../site-url";
import { enabledMethods } from "./methods";
import { buildOrder } from "./ngenius";
import { invoicePageState } from "./settle-plan";

vi.mock("server-only", () => ({}));
afterEach(() => vi.unstubAllEnvs());

describe("which online methods are offered", () => {
  it("offers nothing without a provider, whatever the switches say", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("PAYMENT_PROVIDER", "");
    vi.stubEnv("PAYMENT_TABBY_ENABLED", "true");
    expect(enabledMethods()).toEqual([]);
  });
  it("offers each method only when its own switch is on", () => {
    vi.stubEnv("PAYMENT_PROVIDER", "ngenius");
    for (const k of ["CARD", "TABBY", "TAMARA"]) vi.stubEnv(`PAYMENT_${k}_ENABLED`, "");
    expect(enabledMethods()).toEqual([]);
    vi.stubEnv("PAYMENT_CARD_ENABLED", "true");
    expect(enabledMethods()).toEqual(["card"]);
    vi.stubEnv("PAYMENT_TAMARA_ENABLED", "true");
    expect(enabledMethods()).toEqual(["card", "tamara"]);
    vi.stubEnv("PAYMENT_CARD_ENABLED", "false");
    expect(enabledMethods()).toEqual(["tamara"]);
  });
});

describe("the N-Genius order", () => {
  const input = {
    amountAed: 1050.1,
    invoiceNumber: "SRX-2026-000001",
    invoiceId: "i1",
    method: "card" as const,
    customerEmail: "a@example.com",
    customerName: "Umm Saif Al Ali",
    successUrl: "https://s.test/ok",
    cancelUrl: "https://s.test/no",
  };
  it("sends fils, both names, and no method limit for cards", () => {
    const o = buildOrder(input);
    expect(o.amount).toEqual({ currencyCode: "AED", value: 105010 });
    expect(o.billingAddress).toEqual({ firstName: "Umm", lastName: "Saif Al Ali" });
    expect(o.merchantAttributes).not.toHaveProperty("offerOnly");
    expect(o).not.toHaveProperty("paymentMethod");
  });
  it("limits the page to Tabby, and never sends an empty last name", () => {
    const o = buildOrder({ ...input, method: "tabby", customerName: "Maryam" });
    expect(o.merchantAttributes).toMatchObject({ offerOnly: "TABBY" });
    expect(o.billingAddress.lastName).toBe("Maryam");
  });
});

describe("the client's invoice page", () => {
  const bill = { status: "issued", kind: "bill", student_id: "s", total_aed: 1000, amount_paid: 0 };
  it("never treats coming back from the payment page as proof", () => {
    expect(invoicePageState(bill, false)).toBe("pay");
    expect(invoicePageState(bill, true)).toBe("confirming");
    expect(invoicePageState({ ...bill, status: "paid", amount_paid: 1000 }, true)).toBe("paid");
  });
  it("shows no payment buttons on receipts, paid, cancelled or draft invoices", () => {
    expect(invoicePageState({ ...bill, kind: "receipt" }, false)).toBe("closed");
    expect(invoicePageState({ ...bill, status: "paid" }, false)).toBe("paid");
    expect(invoicePageState({ ...bill, status: "cancelled" }, true)).toBe("cancelled");
    expect(invoicePageState({ ...bill, status: "draft" }, false)).toBe("closed");
  });
});

describe("public links", () => {
  it("uses the public address behind the proxy", () => {
    const req = new Request("https://0.0.0.0:3000/x");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://seedrix.test/");
    expect(publicOrigin(req)).toBe("https://seedrix.test");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "");
    expect(publicOrigin(req)).toBe("https://0.0.0.0:3000");
    expect(invoicePageUrl("https://s.test", "ar", "i1", true)).toBe("https://s.test/ar/payment/invoice/i1?returned=1");
  });
});

describe("the message that carries the payment link", () => {
  const t =
    (m: Record<string, string>): MessageT =>
    (k, v = {}) =>
      m[k].replace(/\{(\w+)\}/g, (_, n) => v[n]);
  const msg = {
    clientName: "Umm Saif",
    studentName: "Saif",
    packageName: "Maths <12 classes>",
    invoiceNumber: "SRX-2026-000010",
    isPaid: false,
    amountPaid: 0,
    amountDue: 1400,
    link: "https://s.test/en/payment/invoice/i1",
    companyName: "Seedrix Learning",
  };
  it("has the name, package, amount, link and the exact warning", () => {
    const text = invoiceMessageText(t(en.invoiceMessage), msg);
    for (const part of ["Umm Saif", "Maths <12 classes>", "1,400.00", msg.link]) expect(text).toContain(part);
    expect(text).toContain("Pay only through this link or to the Seedrix LLC account on your invoice. Never pay cash or a personal account.");
  });
  it("carries the Arabic warning in Arabic", () => {
    expect(invoiceMessageText(t(ar.invoiceMessage), msg)).toContain(ar.invoiceMessage.warning);
    expect(clientLocale("Arabic")).toBe("ar");
    expect(clientLocale(null)).toBe("en");
  });
  it("escapes the email and leaves the warning off receipts", () => {
    expect(invoiceEmail(t(en.invoiceMessage), msg, "en").html).toContain("Maths &lt;12 classes&gt;");
    expect(invoiceEmail(t(en.invoiceMessage), { ...msg, isPaid: true }, "en").html).not.toContain(en.invoiceMessage.warning);
  });
  it("turns a UAE mobile into a WhatsApp link", () => {
    expect(whatsappUrlFor("050 123 4567", "hi")).toBe("https://wa.me/971501234567?text=hi");
    expect(whatsappUrlFor("", "hi")).toBeNull();
  });
  it("has every client text in both languages", () => {
    expect(Object.keys(ar.invoiceMessage)).toEqual(Object.keys(en.invoiceMessage));
    expect(Object.keys(ar.paymentPage).sort()).toEqual(Object.keys(en.paymentPage).sort());
  });
});

describe("the suggested teacher share", () => {
  it("multiplies the agreed rate by the classes, in proportion to a part payment", () => {
    expect(suggestTeacherShare({ amount: 1400, total: 1400, rate: 50, unit: "class", units: 12 })?.share).toBe(600);
    expect(suggestTeacherShare({ amount: 700, total: 1400, rate: 50, unit: "class", units: 12 })?.share).toBe(300);
    expect(suggestTeacherShare({ amount: 1400, total: 1400, rate: 500, unit: "course", units: null })?.share).toBe(500);
  });
  it("suggests nothing without a rate, asks for classes when unknown, and never exceeds the payment", () => {
    expect(suggestTeacherShare({ amount: 1400, total: 1400, rate: null, unit: "class", units: 12 })).toBeNull();
    expect(suggestTeacherShare({ amount: 1400, total: 1400, rate: 50, unit: "class", units: null })?.share).toBeNull();
    expect(suggestTeacherShare({ amount: 100, total: 100, rate: 50, unit: "class", units: 12 })?.share).toBe(100);
  });
  it("reads the number of classes only when it is written", () => {
    expect(unitsFromText("Online: 12 classes, 3 days a week", "class")).toBe(12);
    expect(unitsFromText("Maths grade 5", "class")).toBeNull();
  });
});
