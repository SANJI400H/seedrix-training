import { describe, expect, it } from "vitest";
import { classPay, classUsage, payableClasses, planDates } from "./classes";

const c = (status: string, x = {}) => ({ status, held_on: "2027-01-01", teacher_pay: 40 as number | null, payout_id: null as string | null, teacher_id: "t", ...x });

describe("classes", () => {
  it("counts used and left", () => {
    const list = [c("done"), c("confirmed"), c("disputed"), c("planned"), c("client_cancelled"), c("no_show")];
    expect(classUsage(list, 12)).toMatchObject({ used: 3, left: 9, planned: 1, waiting: 1, disputed: 1 });
    expect(classUsage(list, null).left).toBeNull();
  });
  it("pays only confirmed, unpaid classes of that teacher", () => {
    const list = [c("confirmed"), c("done"), c("confirmed", { payout_id: "o" }), c("confirmed", { teacher_id: "x" }), c("confirmed", { teacher_pay: null }), c("confirmed", { teacher_pay: 0.1 })];
    expect(classPay(payableClasses(list, "t"))).toBe(40.1);
  });
  it("plans dates on the chosen weekdays", () => {
    // 1 January 2027 is a Friday
    expect(planDates("2027-01-01", [0, 2], 4)).toEqual(["2027-01-03", "2027-01-05", "2027-01-10", "2027-01-12"]);
    expect(planDates("2027-01-01", [], 4)).toEqual([]);
  });
});
