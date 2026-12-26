import { describe, expect, it } from "vitest";
import { renewalReport, renewals, renewalsToAsk, type RenewalCourse } from "./renewals";

const course = (id: string, x: Partial<RenewalCourse> = {}): RenewalCourse => ({
  id, student_id: "s1", teacher_id: "t1", rep_id: "r1", start_date: "2026-11-01", created_at: "2026-11-01T00:00:00Z", classes: 12, status: "active", ...x,
});
const held = (id: string, n: number, status = "confirmed") =>
  Array.from({ length: n }, (_, i) => ({ enrolment_id: id, status, held_on: `2026-11-${String(i + 1).padStart(2, "0")}`, teacher_pay: 40, payout_id: null }));

describe("renewals", () => {
  it("asks after class 9 of 12, not before", () => {
    expect(renewals([course("a")], held("a", 8))).toEqual([]);
    expect(renewals([course("a")], held("a", 9))).toMatchObject([{ used: 9, left: 3, dueOn: "2026-11-09", renewed: false }]);
    expect(renewals([course("a")], [...held("a", 8), ...held("a", 3, "no_show")])).toEqual([]);
  });
  it("counts a later course as the renewal, but not one taken at the same time or by another student", () => {
    const first = course("a");
    const is = (x: Partial<RenewalCourse>) => renewals([first, course("b", x)], held("a", 9))[0].renewed;
    expect(is({ start_date: "2026-11-20" })).toBe(true);
    expect(is({ start_date: "2026-11-01" })).toBe(false);
    expect(is({ start_date: "2026-11-20", status: "cancelled" })).toBe(false);
    expect(is({ start_date: "2026-11-20", student_id: "s2" })).toBe(false);
    expect(renewals([course("a", { start_date: "2026-09-01" }), course("b", { start_date: "2026-10-01" })], held("a", 9))[0].renewed).toBe(false);
  });
  it("stops asking 30 days after a course finished", () => {
    const rows = renewals([course("a", { status: "finished", ended_on: "2026-11-30", classes: null })], []);
    expect(renewalsToAsk(rows, "2026-12-30")).toHaveLength(1);
    expect(renewalsToAsk(rows, "2026-12-31")).toHaveLength(0);
  });
  it("reports by teacher and salesperson for the period", () => {
    const rows = renewals([course("a"), course("b", { start_date: "2026-11-20", rep_id: null }), course("c", { student_id: "s2", teacher_id: "t2" })], [...held("a", 9), ...held("c", 10)]);
    expect(renewalReport(rows, "teacher_id", {})).toEqual([{ id: "t1", due: 1, renewed: 1, pct: 100 }, { id: "t2", due: 1, renewed: 0, pct: 0 }]);
    expect(renewalReport(rows, "rep_id", {})).toEqual([{ id: "r1", due: 2, renewed: 1, pct: 50 }]);
    expect(renewalReport(rows, "rep_id", { from: "2026-12-01" })).toEqual([]);
  });
});
