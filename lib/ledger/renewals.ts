import { classUsage } from "./classes";

export type RenewalCourse = {
  id: string;
  student_id: string;
  teacher_id: string | null;
  rep_id: string | null;
  start_date: string | null;
  created_at: string;
  ended_on?: string | null;
  classes: number | null;
  status: string;
};
type ClassRow = { enrolment_id: string; status: string; held_on: string; teacher_pay: number | null; payout_id: string | null };

/** Ask about a renewal after class 9 of 12, and at the same point of any other package. */
export const renewalClass = (packageClasses: number) => Math.ceil(packageClasses * 0.75);

export type Renewal<E> = { e: E; used: number; left: number | null; dueOn: string; renewed: boolean };

const start = (e: RenewalCourse) => e.start_date ?? e.created_at.slice(0, 10);
const minusDays = (d: string, n: number) => new Date(Date.parse(d) - n * 86_400_000).toISOString().slice(0, 10);

/**
 * Every course that has reached the point where the family should renew: most of the
 * package is used, or the course is finished. It counts as renewed when the same student
 * starts another course from two weeks before that day onwards, so two courses taken at the
 * same time are not counted as a renewal of each other.
 */
export function renewals<E extends RenewalCourse>(courses: E[], classes: ClassRow[]): Renewal<E>[] {
  const byCourse = new Map<string, ClassRow[]>();
  for (const c of classes) {
    const list = byCourse.get(c.enrolment_id);
    if (list) list.push(c);
    else byCourse.set(c.enrolment_id, [c]);
  }
  const out: Renewal<E>[] = [];
  for (const e of courses) {
    if (e.status === "cancelled" || e.status === "unconfirmed") continue;
    const mine = byCourse.get(e.id) ?? [];
    const u = classUsage(mine, e.classes);
    const held = mine.filter((c) => ["done", "confirmed", "disputed"].includes(c.status)).map((c) => c.held_on).sort();
    const at = e.classes ? renewalClass(e.classes) : null;
    const dueOn = at && u.used >= at ? held[at - 1] : e.status === "finished" ? (e.ended_on ?? held.at(-1) ?? start(e)) : null;
    if (!dueOn) continue;
    const renewed = courses.some((x) => x.id !== e.id && x.student_id === e.student_id && x.status !== "cancelled" && start(x) > start(e) && start(x) >= minusDays(dueOn, 14));
    out.push({ e, used: u.used, left: u.left, dueOn, renewed });
  }
  return out;
}

/** Not renewed yet: still running, or finished in the last 30 days. Fewest classes left first. */
export function renewalsToAsk<E extends RenewalCourse>(rows: Renewal<E>[], today: string) {
  return rows
    .filter((r) => !r.renewed && (r.e.status !== "finished" || r.dueOn >= minusDays(today, 30)))
    .sort((a, b) => (a.left ?? 0) - (b.left ?? 0) || a.dueOn.localeCompare(b.dueOn));
}

export type RenewalRow = { id: string; due: number; renewed: number; pct: number };

/** Renewals by teacher or by salesperson, for courses that came up in the period. */
export function renewalReport<E extends RenewalCourse>(rows: Renewal<E>[], by: "teacher_id" | "rep_id", r: { from?: string; to?: string }): RenewalRow[] {
  const map = new Map<string, { due: number; renewed: number }>();
  for (const x of rows) {
    if ((r.from && x.dueOn < r.from) || (r.to && x.dueOn > r.to)) continue;
    const id = x.e[by] ?? "none";
    const v = map.get(id) ?? { due: 0, renewed: 0 };
    v.due += 1;
    if (x.renewed) v.renewed += 1;
    map.set(id, v);
  }
  return [...map].map(([id, v]) => ({ id, ...v, pct: Math.round((v.renewed / v.due) * 100) })).sort((a, b) => b.due - a.due);
}
