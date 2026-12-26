import { fromCents, toCents } from "./money";

export type Split = {
  amount: number;
  teacherShare: number;
  salesPct: number;
  vat: number;
  fee: number;
  /** What Seedrix and the salesperson share: amount less VAT, teacher share and payment fee. */
  profit: number;
  /** Commission still due, after any part taken back by a refund. */
  commission: number;
  reversed: number;
  academy: number;
};

export type SplitExtras = {
  /** VAT inside the amount, in %. 0 when VAT is off. */
  vatRate?: number;
  /** Payment fee in AED: the real one when known, else the estimate from cardFee(). */
  fee?: number;
  /** Money already refunded from this payment. */
  refunded?: number;
};

export class SplitError extends Error {}

/** Whole-number division, rounding half up like numeric round(). */
const divRound = (n: number, d: number) => Math.floor((2 * n + d) / (2 * d));

/** Estimated fee of a card payment from the owner's rule. */
export function cardFee(amount: number, pct: number, fixed: number): number {
  const a = toCents(amount);
  return fromCents(Math.min(a, divRound(a * toCents(pct) + toCents(fixed) * 10000, 10000)));
}

/**
 * Split one client payment.
 *   VAT        = the VAT inside the amount
 *   profit     = amount - VAT - teacher share - payment fee
 *   commission = profit x sales %, never below 0, less the part reversed by refunds
 *   academy    = amount - VAT - teacher share - payment fee - commission
 * Mirrors public.client_payment_split() in 009_pay_rules.sql.
 */
export function computeSplit(amount: number, teacherShare: number, salesPct: number, x: SplitExtras = {}): Split {
  const a = toCents(amount);
  const t = toCents(teacherShare);
  const fee = toCents(x.fee ?? 0);
  if (a <= 0) throw new SplitError("Amount must be more than zero");
  if (t < 0) throw new SplitError("Teacher share cannot be negative");
  if (t > a) throw new SplitError("Teacher share cannot be more than the payment");
  if (!(salesPct >= 0 && salesPct <= 100)) throw new SplitError("Sales % must be between 0 and 100");
  if (fee < 0 || fee > a) throw new SplitError("The fee must be between 0 and the payment");
  const vat = a - divRound(a * 10000, 10000 + toCents(x.vatRate ?? 0));
  const profit = a - vat - t - fee;
  const gross = Math.max(0, divRound(profit * toCents(salesPct), 10000));
  const reversed = divRound(gross * Math.min(a, toCents(x.refunded ?? 0)), a);
  const commission = gross - reversed;
  return {
    amount: fromCents(a),
    teacherShare: fromCents(t),
    salesPct,
    vat: fromCents(vat),
    fee: fromCents(fee),
    profit: fromCents(profit),
    commission: fromCents(commission),
    reversed: fromCents(reversed),
    academy: fromCents(profit - commission),
  };
}

/** Same as computeSplit but never throws (for live previews). */
export function previewSplit(amount: number, teacherShare: number, salesPct: number, x: SplitExtras = {}): (Split & { error: null }) | { error: string } {
  try {
    return { ...computeSplit(amount, teacherShare, salesPct, x), error: null };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Invalid split" };
  }
}
