import { fromCents, toCents } from "./money";

type ClassLike = { status: string; held_on: string; teacher_pay: number | null; payout_id: string | null; teacher_id?: string | null };

/** Classes that count against the package: taught, whether or not the parent has answered yet. */
const USED = new Set(["done", "confirmed", "disputed"]);

export function classUsage(classes: ClassLike[], packageClasses: number | null) {
  const n = (s: string) => classes.filter((c) => c.status === s).length;
  const used = classes.filter((c) => USED.has(c.status)).length;
  return {
    used,
    left: packageClasses ? packageClasses - used : null,
    planned: n("planned"),
    waiting: n("done"),
    confirmed: n("confirmed"),
    disputed: n("disputed"),
  };
}

/** Confirmed classes of one teacher that nobody has paid yet. */
export const payableClasses = <T extends ClassLike>(classes: T[], teacherId: string) =>
  classes.filter((c) => c.teacher_id === teacherId && c.status === "confirmed" && !c.payout_id && Number(c.teacher_pay) > 0);

export const classPay = (classes: ClassLike[]) => fromCents(classes.reduce((a, c) => a + toCents(c.teacher_pay ?? 0), 0));

/** The next `count` dates that fall on these weekdays (0 = Sunday), from a start date. */
export function planDates(from: string, weekdays: number[], count: number): string[] {
  const out: string[] = [];
  const d = new Date(`${from}T00:00:00Z`);
  if (!weekdays.length || Number.isNaN(d.getTime())) return out;
  while (out.length < count) {
    if (weekdays.includes(d.getUTCDay())) out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}
