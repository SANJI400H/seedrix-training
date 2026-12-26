import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { todayDubai } from "@/lib/ledger/dates";
import { byId, fetchAll, loadClasses, loadClients, loadEnrolments, loadLeads, loadPayments, loadPayouts, loadQuestions, loadStaff, loadStudents, loadTeachersFull } from "@/lib/portal/data";
import { enrolmentMoney } from "@/lib/portal/enrolments";
import type { LeadNote } from "@/lib/portal/types";
import { writeWorkbook } from "./xlsx";

type Out = Array<Record<string, unknown>>;

/** Everything in the CRM, in the master workbook's layout. Bank details are left out. */
export async function exportMaster(s: SupabaseClient): Promise<{ name: string; data: ArrayBuffer }> {
  const [clients, students, teachers, leads, notes, enrolments, payments, payouts, classes, questions, staff] = await Promise.all([
    loadClients(s), loadStudents(s), loadTeachersFull(s), loadLeads(s), fetchAll<LeadNote>(s, "lead_notes", { order: "created_at", ascending: true }),
    loadEnrolments(s), loadPayments(s), loadPayouts(s), loadClasses(s), loadQuestions(s), loadStaff(s),
  ]);
  const cl = byId(clients), st = byId(students), te = byId(teachers), en = byId(enrolments), sf = byId(staff), po = byId(payouts);
  const rep = (id: string | null) => (id ? sf.get(id)?.full_name : null);
  const clientOf = (studentId?: string) => cl.get(st.get(studentId ?? "")?.client_id ?? "");
  const live = payments.filter((p) => !p.void);
  const order = <T extends { external_ref?: string | null }>(r: T[]) => [...r].sort((a, b) => (a.external_ref ?? "").localeCompare(b.external_ref ?? ""));
  const noteText = new Map<string, string[]>();
  for (const n of notes) noteText.set(n.lead_id, [...(noteText.get(n.lead_id) ?? []), n.body]);

  const rows: Record<string, Out> = {
    questions: questions.map((q) => ({ ...q })),
    clients: order(clients).map((c) => {
      const mine = live.filter((p) => st.get(p.student_id)?.client_id === c.id);
      return { ...c, rep: rep(c.rep_id), "Total received (AED)": mine.reduce((a, p) => a + p.amount, 0), "Last payment": mine.map((p) => p.paid_on).sort().at(-1) };
    }),
    students: order(students).map((x) => ({ ...x, client_ref: cl.get(x.client_id ?? "")?.external_ref, "Client name": cl.get(x.client_id ?? "")?.name })),
    teachers: order(teachers).map((t) => ({ ...t, bank_name: undefined, iban: undefined })),
    enrolments: order(enrolments).map((e) => {
      const m = enrolmentMoney(e, payments, payouts, classes);
      const c = clientOf(e.student_id);
      return {
        ...e, client_ref: c?.external_ref, "Client name": c?.name, rep: rep(e.rep_id), teacher_ref: te.get(e.teacher_id ?? "")?.external_ref,
        Teacher: te.get(e.teacher_id ?? "")?.name, "Received (AED)": m.received, "Client still owes (AED)": m.clientOwes,
      };
    }),
    client_payments: order(live).map((p) => ({
      ...p, enrolment_ref: en.get(p.enrolment_id ?? "")?.external_ref, "Client ID": clientOf(p.student_id)?.external_ref, "Client name": clientOf(p.student_id)?.name,
    })),
    payouts: order(payouts.filter((o) => !o.void)).map((o) => ({
      ...o, payee: o.payee === "To confirm" ? null : o.payee, enrolment_ref: en.get(o.enrolment_id ?? "")?.external_ref, "Client name": clientOf(en.get(o.enrolment_id ?? "")?.student_id)?.name,
    })),
    classes: order(classes).map((c) => ({
      ...c, enrolment_ref: en.get(c.enrolment_id)?.external_ref, payout_ref: po.get(c.payout_id ?? "")?.external_ref,
      "Client name": clientOf(en.get(c.enrolment_id)?.student_id)?.name, Teacher: te.get(c.teacher_id ?? en.get(c.enrolment_id)?.teacher_id ?? "")?.name,
    })),
    leads: order(leads as Array<(typeof leads)[number] & { external_ref?: string | null }>).map((l) => ({ ...l, rep: rep(l.assigned_rep_id), notes: noteText.get(l.id)?.join("\n") })),
  };
  return { name: `Seedrix_CRM_Backup_${todayDubai()}.xlsx`, data: await writeWorkbook(rows) };
}
