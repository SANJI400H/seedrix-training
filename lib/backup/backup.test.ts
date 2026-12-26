import { describe, expect, it } from "vitest";
import { enrolmentMoney } from "@/lib/portal/enrolments";
import type { ClientPayment, Enrolment, Payout } from "@/lib/portal/types";
import { parseDate, parseWorkbook, type Grid } from "./parse";
import { TABS } from "./spec";
import { readWorkbook, writeWorkbook } from "./xlsx";

const book = (o: Record<string, Grid>) => new Map(Object.entries(o));
const PAY = ["Payment ID", "Date", "Enrolment ID", "Amount (AED)", "Method", "Match"];

describe("master workbook parsing", () => {
  it("reads dates as day/month/year and refuses impossible ones", () => {
    expect(parseDate("03/09/2026")).toBe("2026-09-03");
    expect(parseDate(new Date("2026-12-11T00:00:00Z"))).toBe("2026-12-11");
    expect(parseDate("31/09/2026")).toBeNull();
    expect(parseDate("soon")).toBeNull();
  });

  it("holds test transfers and payments without an enrolment", () => {
    const { payload } = parseWorkbook(book({ "Client payments": [PAY, ["PAY-001", "2026-09-01", null, 1, "tabby", "Test payment"], ["PAY-002", "2026-09-01", null, 500, "bank_transfer", "To confirm"], ["PAY-003", "2026-09-01", "EN-001", 500, "bank_transfer", "Matched"]] }));
    expect(payload.client_payments.map((p) => !!p.held)).toEqual([true, true, false]);
    expect(payload.client_payments[0].method).toBe("card");
  });

  it("reports bad rows instead of guessing", () => {
    const { payload, problems } = parseWorkbook(
      book({ "Client payments": [PAY, ["PAY-001", "31/09/2026", "EN-001", "abc", "cheque", ""], ["PAY-002", "2026-09-01", "EN-001", 10, "", ""], ["PAY-002", "2026-09-01", "EN-001", 10, "", ""], [null, "2026-09-01", "EN-001", 10, "", ""], [null, null, null, null, null, null]] }),
    );
    expect(payload.client_payments).toHaveLength(1);
    expect(problems.map((p) => p.row)).toEqual([2, 4, 5]);
  });

  it("maps statuses, yes/no and the team workbook's teacher pay heading", () => {
    const { payload } = parseWorkbook(book({ Enrolments: [["Enrolment ID", "Client ID", "Teacher pay agreed (AED)", "Status"], ["EN-001", "CL-001", "1,200", "to confirm"]] }));
    expect(payload.enrolments[0]).toMatchObject({ teacher_due: 1200, status: "unconfirmed" });
  });

  it("writes a workbook that reads back the same", async () => {
    const row = { external_ref: "CL-001", name: "Test Parent", phone: "+971500000000", terms_accepted: true, terms_accepted_on: "2026-12-01", notes: "line 1\nline 2" };
    const { payload, problems, tabsFound } = parseWorkbook(await readWorkbook(await writeWorkbook({ clients: [row] })));
    expect(problems).toEqual([]);
    expect(tabsFound).toHaveLength(TABS.length);
    expect(payload.clients[0]).toMatchObject(row);
  });
});

describe("enrolment money", () => {
  it("counts only live entries of the course and shows a loss as negative", () => {
    const e = { id: "e", status: "active", agreed_fee: 1700, teacher_due: 700, commission_due: 840 } as Enrolment;
    const p = [{ enrolment_id: "e", amount: 1250, void: false }, { enrolment_id: "e", amount: 99, void: true }, { enrolment_id: "x", amount: 5, void: false }] as ClientPayment[];
    const o = [{ enrolment_id: "e", amount: 350, type: "teacher", void: false }] as Payout[];
    expect(enrolmentMoney(e, p, o)).toMatchObject({ received: 1250, teacherPaid: 350, clientOwes: 450, left: -290 });
  });
});
