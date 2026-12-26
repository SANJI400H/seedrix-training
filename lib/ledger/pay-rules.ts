import { fromCents, toCents } from "./money";
import { cardFee, computeSplit } from "./split";

export const CLASS_TYPES = ["online", "ielts_toefl", "home_1_6", "home_7_12", "online_premium"] as const;
export type ClassType = (typeof CLASS_TYPES)[number];
export const CLASS_TYPE_LABEL: Record<ClassType, string> = {
  online: "Online",
  ielts_toefl: "IELTS or TOEFL",
  home_1_6: "Home, Grades 1 to 6",
  home_7_12: "Home, Grades 7 to 12",
  online_premium: "Online premium",
};

export const STEPS = [1, 2, 3] as const;
export type Step = (typeof STEPS)[number];
export const STEP_LABEL: Record<Step, string> = { 1: "1 to 2 paying students", 2: "3 to 5 paying students", 3: "6 or more paying students" };
export const stepFor = (payingStudents: number): Step => (payingStudents >= 6 ? 3 : payingStudents >= 3 ? 2 : 1);

export type SaleType = "new" | "renewal";
export const SALE_LABEL: Record<SaleType, string> = { new: "New client", renewal: "Renewal" };

export type PayRule = {
  id: string;
  starts_on: string;
  new_pct: number;
  renewal_pct: number;
  card_fee_pct: number;
  card_fee_fixed: number;
  created_at: string;
  created_by: string | null;
};
export type TeacherRate = { id: string; starts_on: string; class_type: ClassType; step: number; rate_aed: number; created_at: string };
export type PriceItem = {
  id: string;
  code: string;
  name: string;
  class_type: ClassType;
  classes: number | null;
  price_aed: number;
  confirmed: boolean;
  on_sale: boolean;
  sort: number;
};

/** The row in force on a date: latest start date, then the last one saved. */
function inForce<T extends { starts_on: string; created_at: string }>(rows: T[], date: string): T | null {
  return rows.reduce<T | null>(
    (best, r) => (r.starts_on > date || (best && (r.starts_on < best.starts_on || (r.starts_on === best.starts_on && r.created_at < best.created_at))) ? best : r),
    null,
  );
}
export const ruleOn = (rules: PayRule[], date: string) => inForce(rules, date);
export const rateOn = (rates: TeacherRate[], type: ClassType, step: number, date: string): number | null =>
  inForce(rates.filter((r) => r.class_type === type && r.step === step), date)?.rate_aed ?? null;

export const salePct = (rule: PayRule, sale: SaleType) => (sale === "new" ? rule.new_pct : rule.renewal_pct);

/** Warn when Seedrix keeps less than this part of the price. */
export const LOW_SHARE_PCT = 40;

/** Seedrix's part of the money the client paid, in % (one decimal), after VAT is taken out. */
export function keptPct(p: { amount: number; vat_amount?: number | null; academy: number }): number | null {
  const net = toCents(p.amount) - toCents(p.vat_amount ?? 0);
  return net > 0 ? Math.round((toCents(p.academy) / net) * 1000) / 10 : null;
}

/** What Seedrix keeps on a package sold in full, by card when a fee is set. */
export function packageShare(input: { price: number; classes: number; rate: number; pct: number; vatRate?: number; feePct?: number; feeFixed?: number }) {
  const teacher = fromCents(toCents(input.rate) * input.classes);
  if (teacher > input.price) return null;
  const s = computeSplit(input.price, teacher, input.pct, { vatRate: input.vatRate ?? 0, fee: cardFee(input.price, input.feePct ?? 0, input.feeFixed ?? 0) });
  return { ...s, kept: keptPct({ amount: s.amount, vat_amount: s.vat, academy: s.academy }) as number };
}

export type SaleHistory = { id: string; student_id: string; client_id: string | null; enrolment_id: string | null; paid_on: string; amount: number; sale_type: SaleType | null };

/** New client or renewal, from the client's history. Mirrors public.suggest_sale_type() in 009_pay_rules.sql. */
export function suggestSaleType(
  c: { studentId: string; clientId: string | null; enrolmentId: string | null; paidOn: string; agreedFee: number; hasCourses: boolean },
  payments: SaleHistory[],
): SaleType {
  const before = payments
    .filter((p) => (p.student_id === c.studentId || (c.clientId && p.client_id === c.clientId)) && p.paid_on <= c.paidOn)
    .sort((a, b) => a.paid_on.localeCompare(b.paid_on));
  if (!before.length) return "new";
  if (c.enrolmentId) {
    const first = before.find((p) => p.enrolment_id === c.enrolmentId);
    if (!first) return "renewal";
    return first.sale_type ?? (before.some((p) => p.paid_on < first.paid_on && p.enrolment_id !== c.enrolmentId) ? "renewal" : "new");
  }
  const paid = before.reduce((a, p) => a + toCents(p.amount), 0);
  if (!c.hasCourses && before.every((p) => p.student_id === c.studentId) && c.agreedFee > 0 && paid < toCents(c.agreedFee)) {
    return before[before.length - 1].sale_type ?? "new";
  }
  return "renewal";
}
