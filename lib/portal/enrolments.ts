import { fmtDate } from "@/lib/ledger/dates";
import { fromCents, toCents } from "@/lib/ledger/money";
import type { SaleHistory } from "@/lib/ledger/pay-rules";
import type { ClassLog, ClientPayment, Enrolment, Payout, Student } from "./types";

export function enrolmentLabel(e: Enrolment, students: Array<Pick<Student, "id" | "name">>) {
  const who = students.find((s) => s.id === e.student_id)?.name ?? "Student";
  return [e.external_ref, who, e.course, e.start_date ? fmtDate(e.start_date) : null].filter(Boolean).join(" · ");
}

/** Earlier payments in the shape suggestSaleType() needs. */
export function saleHistory(payments: ClientPayment[], students: Array<Pick<Student, "id" | "client_id">>): SaleHistory[] {
  const client = new Map(students.map((s) => [s.id, s.client_id]));
  return payments
    .filter((p) => !p.void)
    .map((p) => ({ id: p.id, student_id: p.student_id, client_id: client.get(p.student_id) ?? null, enrolment_id: p.enrolment_id ?? null, paid_on: p.paid_on, amount: p.amount, sale_type: p.sale_type ?? null }));
}

/** Money received and paid out for one course, counting only entries that are not void. */
export function enrolmentMoney(e: Enrolment, payments: ClientPayment[], payouts: Payout[], classes: ClassLog[] = []) {
  const add = (rows: Array<{ amount: number }>) => rows.reduce((a, r) => a + toCents(r.amount), 0);
  // a payout made from classes can cover several courses, so each course counts its own classes
  const mine = payouts.filter((o) => o.enrolment_id === e.id && !o.void && !o.from_classes);
  const fromClasses = new Set(payouts.filter((o) => o.from_classes && !o.void).map((o) => o.id));
  const paidClasses = classes.filter((c) => c.enrolment_id === e.id && c.payout_id && fromClasses.has(c.payout_id));
  const received = add(payments.filter((p) => p.enrolment_id === e.id && !p.void));
  const refund = add(mine.filter((o) => o.type === "refund"));
  const teacherPaid = add(mine.filter((o) => o.type === "teacher")) + add(paidClasses.map((c) => ({ amount: c.teacher_pay ?? 0 })));
  const commissionPaid = add(mine.filter((o) => o.type === "commission"));
  const known = e.teacher_due !== null;
  const counts = e.status !== "not_started" && e.status !== "unconfirmed" && e.status !== "cancelled";
  return {
    received: fromCents(received),
    refund: fromCents(refund),
    teacherPaid: fromCents(teacherPaid),
    commissionPaid: fromCents(commissionPaid),
    clientOwes: counts && e.agreed_fee !== null ? fromCents(Math.max(0, toCents(e.agreed_fee) - received)) : null,
    /** What is left for Seedrix after agreed teacher pay, commission and refunds. */
    left: known ? fromCents(received - refund - toCents(e.teacher_due) - toCents(e.commission_due ?? 0)) : null,
  };
}
