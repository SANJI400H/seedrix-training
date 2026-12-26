import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeDb } from "../testing/fake-db";

const h = vi.hoisted(() => ({ db: null as unknown, problem: vi.fn(), confirmation: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase", () => ({ getSupabaseAdmin: () => h.db }));
vi.mock("@/lib/invoice-pdf", () => ({ buildInvoicePdf: async () => new Uint8Array() }));
vi.mock("@/lib/email", () => ({
  notifyPaymentProblem: h.problem,
  notifyRecruitPaid: vi.fn(),
  sendPaymentConfirmation: h.confirmation,
}));
// the real N-Genius gateway, loaded with import because the app's lazy require is bundler-only
vi.mock("@/lib/payments/provider", async (original) => {
  const real = await original<typeof import("./provider")>();
  const { NGeniusGateway } = await import("./ngenius");
  return {
    ...real,
    getPaymentGateway: () => {
      if (real.paymentProvider() !== "ngenius") throw new real.PaymentsUnavailableError("off");
      return new NGeniusGateway();
    },
  };
});

const INVOICE = "11111111-1111-4111-8111-111111111111";
const STUDENT = "22222222-2222-4222-8222-222222222222";
let db: ReturnType<typeof fakeDb>;
let orders: Record<string, unknown>[];
/** What N-Genius answers when the app reads the order back. */
let captured: { value: number; state: string; ref: string; name?: string };

function setup(invoice: Record<string, unknown> = {}) {
  db = fakeDb({
    invoices: [
      { id: INVOICE, invoice_number: "SRX-2026-000010", kind: "bill", status: "issued", student_id: STUDENT, total_aed: 1000, amount_paid: 0, client_name: "Umm Saif", client_email: "parent@example.com", locale: "en", ...invoice },
    ],
    students: [{ id: STUDENT, rep_id: "rep-1" }],
    client_payments: [],
    payments: [],
  });
  h.db = db;
}

beforeEach(() => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("PAYMENT_PROVIDER", "ngenius");
  vi.stubEnv("NGENIUS_API_KEY", "test");
  vi.stubEnv("NGENIUS_OUTLET_ID", "outlet");
  vi.stubEnv("NGENIUS_WEBHOOK_SECRET", "hook");
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://site.test/");
  for (const k of ["PAYMENT_CARD_ENABLED", "PAYMENT_TABBY_ENABLED", "PAYMENT_TAMARA_ENABLED"]) vi.stubEnv(k, k === "PAYMENT_CARD_ENABLED" ? "true" : "");
  vi.spyOn(console, "error").mockImplementation(() => {});
  orders = [];
  captured = { value: 100000, state: "CAPTURED", ref: "order-1" };
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (url.endsWith("/access-token")) return Response.json({ access_token: "t" });
    if (init?.method === "POST") {
      orders.push(JSON.parse(String(init.body)));
      return Response.json({ reference: "order-1", _links: { payment: { href: "https://pay.test/1" } } });
    }
    const amount = { currencyCode: "AED", value: captured.value };
    return Response.json({
      reference: captured.ref,
      merchantDefinedData: { invoiceId: INVOICE },
      amount,
      _embedded: { payment: [{ state: captured.state, paymentMethod: { name: captured.name ?? "VISA" }, amount }] },
    });
  });
  setup();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  h.problem.mockClear();
  h.confirmation.mockClear();
});

async function pay(body: Record<string, unknown> = {}) {
  const { POST } = await import("@/app/api/payments/invoice-pay/route");
  const res = await POST(
    new Request("https://0.0.0.0:3000/api/payments/invoice-pay", {
      method: "POST",
      body: JSON.stringify({ invoiceId: INVOICE, method: "card", locale: "en", ...body }),
    }),
  );
  return { status: res.status, body: await res.json() };
}
async function webhook(secret = "hook") {
  const { POST } = await import("@/app/api/payments/webhook/route");
  return POST(
    new Request("https://0.0.0.0:3000/api/payments/webhook", {
      method: "POST",
      headers: { "x-ngenius-webhook-secret": secret },
      body: JSON.stringify({ eventName: "CAPTURED", order: { reference: captured.ref } }),
    }),
  );
}
const invoice = () => db.tables.invoices[0];

describe("starting an online payment", () => {
  it("charges the full amount due and returns to the public address, not the internal one", async () => {
    const r = await pay();
    expect(r).toEqual({ status: 200, body: { redirectUrl: "https://pay.test/1" } });
    expect(orders[0]).toMatchObject({
      amount: { currencyCode: "AED", value: 100000 },
      merchantAttributes: {
        redirectUrl: `https://site.test/en/payment/invoice/${INVOICE}?returned=1`,
        cancelUrl: `https://site.test/en/payment/invoice/${INVOICE}`,
      },
    });
  });
  it("charges only what is left on a part-paid invoice", async () => {
    setup({ status: "partial", amount_paid: 400 });
    await pay();
    expect(orders[0]).toMatchObject({ amount: { value: 60000 } });
  });
  it("ignores an amount sent by the client", async () => {
    await pay({ amount: 1, amountAed: 1, total_aed: 1 });
    expect(orders[0]).toMatchObject({ amount: { value: 100000 } });
  });
  it.each([
    ["cancelled", { status: "cancelled" }],
    ["paid", { status: "paid", amount_paid: 1000 }],
    ["a receipt", { kind: "receipt" }],
  ])("refuses an invoice that is %s", async (_, over) => {
    setup(over);
    expect((await pay()).status).toBe(409);
    expect(orders).toHaveLength(0);
  });
  it("refuses when no provider is configured", async () => {
    vi.stubEnv("PAYMENT_PROVIDER", "");
    expect(await pay()).toEqual({ status: 503, body: { error: "payments_unavailable" } });
  });
  it("refuses card too until it is switched on, even with a provider set", async () => {
    vi.stubEnv("PAYMENT_CARD_ENABLED", "");
    expect((await pay()).body).toEqual({ error: "method_unavailable" });
    expect(orders).toHaveLength(0);
  });
  it("refuses Tabby and Tamara until each is switched on", async () => {
    expect((await pay({ method: "tabby" })).body).toEqual({ error: "method_unavailable" });
    expect((await pay({ method: "tamara" })).body).toEqual({ error: "method_unavailable" });
    vi.stubEnv("PAYMENT_TABBY_ENABLED", "true");
    expect((await pay({ method: "tabby" })).status).toBe(200);
    expect(orders[0]).toMatchObject({ merchantAttributes: { offerOnly: "TABBY" } });
    expect((await pay({ method: "tamara" })).status).toBe(409);
  });
  it("reports a provider failure without recording anything", async () => {
    vi.stubGlobal("fetch", async () => new Response("no", { status: 500 }));
    expect(await pay()).toEqual({ status: 502, body: { error: "provider_error" } });
    expect(db.tables.payments).toHaveLength(0);
  });
});

describe("the payment webhook", () => {
  it("records a full payment with the teacher share still needed", async () => {
    expect((await webhook()).status).toBe(200);
    expect(db.tables.client_payments).toHaveLength(1);
    expect(db.tables.client_payments[0]).toMatchObject({
      amount: 1000,
      method: "card",
      bank_ref: "online:order-1",
      rep_id: "rep-1",
      teacher_share: 0,
      teacher_share_pending: true,
      overpay_confirmed: false,
    });
    expect(invoice().status).toBe("paid");
    expect(h.confirmation).toHaveBeenCalledTimes(1);
  });
  it("records a part payment and leaves the rest due", async () => {
    captured.value = 40000;
    await webhook();
    expect(invoice()).toMatchObject({ status: "partial", amount_paid: 400 });
    expect(h.confirmation).not.toHaveBeenCalled();
  });
  it("records the same webhook only once", async () => {
    await webhook();
    await webhook();
    expect(db.tables.client_payments).toHaveLength(1);
    expect(invoice().amount_paid).toBe(1000);
    expect(h.confirmation).toHaveBeenCalledTimes(1);
  });
  it("records the amount really captured when it is not the amount due, and flags too much", async () => {
    captured.value = 120000;
    await webhook();
    expect(db.tables.client_payments[0]).toMatchObject({ amount: 1200, overpay_confirmed: true });
  });
  it("does not mark a website invoice paid when too little arrived", async () => {
    setup({ kind: null, student_id: null });
    captured.value = 100;
    await webhook();
    expect(invoice().status).toBe("issued");
    expect(h.problem).toHaveBeenCalledTimes(1);
  });
  it("puts a website purchase in the ledger once and emails the receipt", async () => {
    setup({ kind: null, student_id: null });
    await webhook();
    await webhook();
    expect(db.tables.client_payments).toHaveLength(1);
    expect(db.tables.client_payments[0]).toMatchObject({ amount: 1000, bank_ref: "online:order-1", teacher_share_pending: true });
    expect(invoice()).toMatchObject({ status: "paid", kind: "bill" });
    expect(h.confirmation).toHaveBeenCalledTimes(1);
  });
  it("keeps money for a cancelled invoice out of the ledger and tells the team once", async () => {
    setup({ status: "cancelled" });
    await webhook();
    await webhook();
    expect(db.tables.client_payments).toHaveLength(0);
    expect(invoice().status).toBe("cancelled");
    expect(db.tables.payments).toHaveLength(1);
    expect(db.tables.payments[0]).toMatchObject({ status: "failed", amount_aed: 1000 });
    expect(h.problem).toHaveBeenCalledTimes(1);
  });
  it("ignores payments that were not captured", async () => {
    captured.state = "FAILED";
    await webhook();
    expect(db.tables.client_payments).toHaveLength(0);
  });
  it("refuses a wrong secret and a missing provider", async () => {
    expect((await webhook("wrong")).status).toBe(401);
    vi.stubEnv("PAYMENT_PROVIDER", "");
    expect((await webhook()).status).toBe(503);
    expect(db.tables.client_payments).toHaveLength(0);
  });
  it("cannot be settled by visiting the test-mode address", async () => {
    const { GET } = await import("@/app/api/payments/webhook/route");
    const res = await GET(new Request(`https://0.0.0.0:3000/api/payments/webhook?invoice=${INVOICE}`));
    expect(res.status).toBe(403);
    expect(invoice().status).toBe("issued");
  });
});

describe("quoted invoices", () => {
  async function quote(settings: Record<string, unknown>) {
    vi.stubEnv("INVOICE_ADMIN_SECRET", "s3cret");
    setup();
    db.tables.settings = [settings];
    const { POST } = await import("@/app/api/invoices/route");
    const res = await POST(
      new Request("https://0.0.0.0:3000/api/invoices", {
        method: "POST",
        headers: { "x-admin-secret": "s3cret" },
        body: JSON.stringify({ service: "Tuition", amountAed: 1050, clientName: "Umm Saif", clientMobile: "0501234567" }),
      }),
    );
    expect(res.status).toBe(200);
    return db.tables.invoices[1];
  }
  it("has no VAT while VAT is off, or when no TRN is set", async () => {
    expect(await quote({ vat_enabled: false, vat_rate: 5, trn: "1" })).toMatchObject({ amount_aed: 1050, vat_aed: 0, total_aed: 1050 });
    expect(await quote({ vat_enabled: true, vat_rate: 5, trn: "" })).toMatchObject({ vat_aed: 0, total_aed: 1050 });
  });
  it("shows the VAT inside the quoted amount when VAT is on", async () => {
    expect(await quote({ vat_enabled: true, vat_rate: 5, trn: "100" })).toMatchObject({ amount_aed: 1000, vat_aed: 50, total_aed: 1050, vat_rate: 5 });
  });
});
