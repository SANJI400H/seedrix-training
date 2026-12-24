import { fmtDate } from "@/lib/ledger/dates";
import { fromCents, toCents } from "@/lib/ledger/money";
import type { ClientPayment, Enrolment, Payout, Student } from "./types";

export function enrolmentLabel(e: Enrolment, students: Array<Pick<Student, "id" | "name">>) {
  const who = students.find((s) => s.id === e.student_id)?.name ?? "Student";
  return [e.external_ref, who, e.course, e.start_date ? fmtDate(e.start_date) : null].filter(Boolean).join(" · ");
}

/** Money received and paid out for one course, counting only entries that are not void. */
export function enrolmentMoney(e: Enrolment, payments: ClientPayment[], payouts: Payout[]) {
  const add = (rows: Array<{ amount: number }>) => rows.reduce((a, r) => a + toCents(r.amount), 0);
  const mine = payouts.filter((o) => o.enrolment_id === e.id && !o.void);
  const received = add(payments.filter((p) => p.enrolment_id === e.id && !p.void));
  const refund = add(mine.filter((o) => o.type === "refund"));
  const teacherPaid = add(mine.filter((o) => o.type === "teacher"));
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
