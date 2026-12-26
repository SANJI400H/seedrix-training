import { describe, expect, it } from "vitest";
import { commissionPayable } from "./balances";
import { keptPct, packageShare, rateOn, ruleOn, stepFor, suggestSaleType, type PayRule, type SaleHistory, type TeacherRate } from "./pay-rules";
import { cardFee, computeSplit } from "./split";
import type { MatchLike, PaymentLike, PayoutLike } from "./types";

const rule = (id: string, starts_on: string, new_pct = 30, renewal_pct = 10, created_at = starts_on): PayRule => ({ id, starts_on, new_pct, renewal_pct, card_fee_pct: 0, card_fee_fixed: 0, created_at, created_by: null });

describe("split with VAT, fee and refunds", () => {
  it("takes VAT, teacher and fee off before commission", () => {
    // the same numbers as supabase/tests/pay_rules.sql
    expect(cardFee(1050, 2.5, 1)).toBe(27.25);
    expect(computeSplit(1050, 400, 5, { vatRate: 5, fee: 27.25 })).toMatchObject({ vat: 50, fee: 27.25, commission: 28.64, academy: 544.11 });
    expect(computeSplit(1050, 400, 5, { vatRate: 5, fee: 20, refunded: 525 })).toMatchObject({ commission: 14.5, reversed: 14.5, academy: 565.5 });
  });
  it("never gives negative commission", () => {
    expect(computeSplit(100, 100, 30, { vatRate: 5 })).toMatchObject({ commission: 0, academy: -4.76 });
  });
  it("a full refund takes all commission back", () => {
    expect(computeSplit(1000, 0, 30, { refunded: 1500 }).commission).toBe(0);
  });
});

describe("rules in force", () => {
  it("picks the latest start date, then the last one saved", () => {
    const rules = [rule("a", "2027-01-01"), rule("b", "2027-03-01", 20, 5, "2027-02-01"), rule("c", "2027-03-01", 25, 5, "2027-02-02")];
    expect(ruleOn(rules, "2026-12-31")).toBeNull();
    expect(ruleOn(rules, "2027-02-28")?.id).toBe("a");
    expect(ruleOn(rules, "2027-03-01")?.id).toBe("c");
  });
  it("finds the teacher rate for the step", () => {
    const rates: TeacherRate[] = [
      { id: "1", starts_on: "2027-01-01", class_type: "online", step: 2, rate_aed: 45, created_at: "1" },
      { id: "2", starts_on: "2027-06-01", class_type: "online", step: 2, rate_aed: 48, created_at: "2" },
    ];
    expect(rateOn(rates, "online", 2, "2027-05-31")).toBe(45);
    expect(rateOn(rates, "online", 2, "2027-06-01")).toBe(48);
    expect(rateOn(rates, "online", 3, "2027-06-01")).toBeNull();
    expect([0, 2, 3, 5, 6].map(stepFor)).toEqual([1, 1, 2, 2, 3]);
  });
});

describe("what Seedrix keeps", () => {
  it("is worked out on the price without VAT", () => {
    expect(packageShare({ price: 1200, classes: 12, rate: 40, pct: 30 })?.kept).toBe(42);
    expect(packageShare({ price: 1200, classes: 12, rate: 50, pct: 30 })?.kept).toBe(35);
    expect(packageShare({ price: 1400, classes: 12, rate: 40, pct: 30 })?.kept).toBe(46);
    expect(packageShare({ price: 2050, classes: 12, rate: 75, pct: 30 })?.kept).toBe(39.3);
    expect(packageShare({ price: 100, classes: 12, rate: 40, pct: 30 })).toBeNull();
    expect(keptPct({ amount: 105, vat_amount: 5, academy: 50 })).toBe(50);
  });
});

describe("new client or renewal", () => {
  const h = (id: string, paid_on: string, x: Partial<SaleHistory> = {}): SaleHistory => ({ id, student_id: "s", client_id: "c", enrolment_id: null, paid_on, amount: 600, sale_type: null, ...x });
  const who = (x = {}) => ({ studentId: "s", clientId: "c", enrolmentId: null as string | null, paidOn: "2027-03-01", agreedFee: 1200, hasCourses: false, ...x });
  it("first payment is a new client", () => expect(suggestSaleType(who(), [h("later", "2027-04-01")])).toBe("new"));
  it("a brother or sister of a client is a renewal", () => expect(suggestSaleType(who(), [h("a", "2027-01-01", { student_id: "other" })])).toBe("renewal"));
  it("instalments keep the type of the first one", () => {
    expect(suggestSaleType(who({ enrolmentId: "e1", hasCourses: true }), [h("a", "2027-01-01", { enrolment_id: "e1", sale_type: "new" })])).toBe("new");
    expect(suggestSaleType(who({ enrolmentId: "e2", hasCourses: true }), [h("a", "2027-01-01", { enrolment_id: "e1", sale_type: "new" })])).toBe("renewal");
  });
  it("with no course, the first agreed fee is still a new client until it is paid", () => {
    expect(suggestSaleType(who(), [h("a", "2027-01-01")])).toBe("new");
    expect(suggestSaleType(who(), [h("a", "2027-01-01", { amount: 1200 })])).toBe("renewal");
  });
});

describe("commission that can be paid now", () => {
  const p = (id: string, commission: number): PaymentLike => ({ id, student_id: "s", paid_on: "2027-01-01", amount: 1000, teacher_share: 0, commission, academy: 0, method: "bank_transfer", void: false, rep_id: "r" });
  const m = (id: string, amount = 1000): MatchLike => ({ id: "m" + id, client_payment_id: id, payout_id: null, bank_line_id: "l", matched_amount: amount, unmatched_at: null });
  const o = (id: string, amount: number): PayoutLike => ({ id: "o" + id, type: "commission", amount, client_payment_id: id, paid_on: "2027-01-02", void: false });
  it("counts only matched payments, less what was paid", () => {
    expect(commissionPayable([p("a", 300), p("b", 300), p("c", 300)], [o("a", 100)], [m("a"), m("c", 999)])).toBe(200);
  });
  it("shows what must come back after a refund", () => {
    expect(commissionPayable([p("a", 0)], [o("a", 100)], [m("a")])).toBe(-100);
  });
});
