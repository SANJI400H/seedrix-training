import { fromCents, toCents } from "./money";

export type PayUnit = "hour" | "class" | "course";

export type ShareSuggestion = {
  /** Suggested teacher share in AED, or null when the number of classes isn't known. */
  share: number | null;
  /** Classes (or hours) the invoice covers, when known. */
  units: number | null;
  explain: string;
};

const UNIT_WORDS: Record<"hour" | "class", RegExp> = {
  hour: /(\d{1,3})\s*[- ]?\s*(?:hours?|hrs?)\b/i,
  class: /(\d{1,3})\s*[- ]?\s*(?:class(?:es)?|sessions?|lessons?)\b/i,
};

/** "12 classes, 3 days a week" -> 12. Only an explicit number next to the word counts. */
export function unitsFromText(text: string | null | undefined, unit: "hour" | "class"): number | null {
  const m = (text ?? "").match(UNIT_WORDS[unit]);
  const n = m ? Number(m[1]) : 0;
  return n > 0 ? n : null;
}

/**
 * Suggested teacher share for one payment from the teacher's agreed rate.
 * A part payment gets the same part of the teacher's pay. It is only a suggestion:
 * an owner or admin always confirms the amount.
 */
export function suggestTeacherShare(input: {
  amount: number;
  /** Total this payment belongs to: the invoice total, or the agreed fee. */
  total: number | null;
  rate: number | null | undefined;
  unit: PayUnit | null | undefined;
  units: number | null;
}): ShareSuggestion | null {
  const { amount, rate, unit } = input;
  if (!rate || rate <= 0 || !unit || amount <= 0) return null;
  if (unit !== "course" && !input.units) {
    return { share: null, units: null, explain: `The teacher's rate is AED ${rate} per ${unit}. The number of ${unit === "class" ? "classes" : "hours"} isn't on the invoice.` };
  }
  const full = unit === "course" ? toCents(rate) : toCents(rate) * (input.units as number);
  const total = input.total && input.total > 0 ? toCents(input.total) : toCents(amount);
  const part = Math.min(1, toCents(amount) / total);
  const share = Math.min(toCents(amount), Math.round(full * part));
  const base = unit === "course" ? `AED ${rate} for the course` : `${input.units} × AED ${rate} per ${unit}`;
  return {
    share: fromCents(share),
    units: unit === "course" ? null : input.units,
    explain: part < 1 ? `${base}, for the ${Math.round(part * 100)}% paid here` : base,
  };
}
