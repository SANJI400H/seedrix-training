import Link from "next/link";
import { notFound } from "next/navigation";
import { saveClass, saveEnrolment } from "@/app/admin/actions/enrolments";
import { ActionForm } from "@/components/portal/action-form";
import { EnrolmentFields } from "@/components/portal/enrolment-fields";
import { RowHistory } from "@/components/portal/row-history";
import { Card, Field, Grid, Kpi, Money, PageHeader, Pill, SectionTitle, Table, Td, Th, inputCls } from "@/components/portal/ui";
import { fmtDate, todayDubai } from "@/lib/ledger/dates";
import { isManager, requireStaff } from "@/lib/portal/auth";
import { loadClasses, loadEnrolments, loadPayments, loadPayouts, loadPricing, loadStaff, loadStudents, loadTeachers, staffByUser } from "@/lib/portal/data";
import { enrolmentMoney } from "@/lib/portal/enrolments";
import { CLASS_LABEL, CLASS_STATUSES, ENROLMENT_LABEL, PAYOUT_LABEL, type ClassLog } from "@/lib/portal/types";

export const dynamic = "force-dynamic";

function ClassFields({ c, manager }: { c?: ClassLog; manager: boolean }) {
  return (
    <Grid cols={4}>
      <Field label="Date">
        <input className={inputCls} type="date" name="held_on" required max={todayDubai()} defaultValue={c?.held_on ?? todayDubai()} />
      </Field>
      <Field label="Class number">
        <input className={inputCls} type="number" min="1" name="class_no" defaultValue={c?.class_no ?? ""} />
      </Field>
      <Field label="Students present">
        <input className={inputCls} type="number" min="0" name="students_present" defaultValue={c?.students_present ?? ""} />
      </Field>
      <Field label="Length (minutes)">
        <input className={inputCls} type="number" min="1" name="minutes" defaultValue={c?.minutes ?? ""} />
      </Field>
      <Field label="Status">
        <select className={inputCls} name="status" defaultValue={c?.status ?? "done"}>
          {CLASS_STATUSES.map((s) => (
            <option key={s} value={s}>
              {CLASS_LABEL[s]}
            </option>
          ))}
        </select>
      </Field>
      {manager ? (
        <Field label="Teacher pay (AED)">
          <input className={inputCls} type="number" min="0" step="0.01" name="teacher_pay" defaultValue={c?.teacher_pay ?? ""} />
        </Field>
      ) : null}
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="teacher_confirmed" defaultChecked={c?.teacher_confirmed} className="h-4 w-4" /> Teacher confirmed
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="client_confirmed" defaultChecked={c?.client_confirmed} className="h-4 w-4" /> Client confirmed
      </label>
      <Field label="Notes" className="sm:col-span-2">
        <input className={inputCls} name="notes" defaultValue={c?.notes ?? ""} />
      </Field>
    </Grid>
  );
}

export default async function EnrolmentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, me } = await requireStaff();
  const manager = isManager(me.role);
  const [enrolments, students, teachers, staff, payments, payouts, allClasses, pricing] = await Promise.all([
    loadEnrolments(supabase), loadStudents(supabase), loadTeachers(supabase), loadStaff(supabase),
    loadPayments(supabase), loadPayouts(supabase), loadClasses(supabase),
    manager ? loadPricing(supabase) : null,
  ]);
  const e = enrolments.find((x) => x.id === id);
  if (!e) notFound();
  const student = students.find((s) => s.id === e.student_id);
  const teacher = teachers.find((t) => t.id === e.teacher_id);
  const m = enrolmentMoney(e, payments, payouts);
  const pays = payments.filter((p) => p.enrolment_id === id);
  const outs = payouts.filter((o) => o.enrolment_id === id);
  const classes = allClasses.filter((c) => c.enrolment_id === id);
  const done = classes.filter((c) => c.status === "done").length;

  return (
    <>
      <PageHeader
        title={e.course ?? "Enrolment"}
        sub={
          <span className="flex flex-wrap items-center gap-2">
            {student ? (
              <Link href={`/admin/students/${student.id}`} className="font-bold text-seedrix-green underline">
                {student.name}
              </Link>
            ) : null}
            {teacher ? <span>with {teacher.name}</span> : <span>no teacher yet</span>}
            <Pill tone={e.status === "active" ? "good" : e.status === "unconfirmed" ? "warn" : "muted"}>{ENROLMENT_LABEL[e.status]}</Pill>
            <span className="font-mono text-xs">{e.external_ref}</span>
          </span>
        }
      />
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Received" value={m.received} note={e.agreed_fee !== null ? <>of AED <Money value={e.agreed_fee} /></> : "No agreed price"} />
        <Kpi label="Client still owes" value={m.clientOwes ?? 0} tone={m.clientOwes ? "warn" : undefined} />
        {manager ? (
          <>
            <Kpi label="Teacher pay agreed" value={e.teacher_due ?? 0} note={<>AED <Money value={m.teacherPaid} /> linked payouts so far</>} />
            <Kpi label="Left for Seedrix" value={m.left ?? 0} tone={(m.left ?? 0) < 0 ? "bad" : undefined} note={m.left === null ? "Teacher pay not known yet" : "After teacher pay, commission and refunds"} />
          </>
        ) : null}
      </div>
      {e.notes ? <Card className="whitespace-pre-wrap text-sm">{e.notes}</Card> : null}

      <section className="flex flex-col gap-2">
        <SectionTitle>
          Classes ({done}
          {e.classes ? ` of ${e.classes}` : ""} done)
        </SectionTitle>
        <Card>
          <details>
            <summary className="cursor-pointer text-sm font-bold text-seedrix-darkest">Log a class</summary>
            <div className="mt-3">
              <ActionForm action={saveClass.bind(null, id, null)} submitLabel="Save class" resetOnSuccess>
                <ClassFields manager={manager} />
              </ActionForm>
            </div>
          </details>
        </Card>
        {classes.map((c) => (
          <Card key={c.id} className="p-3">
            <details>
              <summary className="flex cursor-pointer flex-wrap items-center gap-2 text-sm">
                <b>{fmtDate(c.held_on)}</b>
                {c.class_no ? <span>Class {c.class_no}</span> : null}
                <Pill tone={c.status === "done" ? "good" : "warn"}>{CLASS_LABEL[c.status]}</Pill>
                <Pill tone={c.teacher_confirmed && c.client_confirmed ? "good" : "warn"}>
                  {c.teacher_confirmed && c.client_confirmed ? "Both confirmed" : c.teacher_confirmed ? "Client not confirmed" : c.client_confirmed ? "Teacher not confirmed" : "Not confirmed"}
                </Pill>
              </summary>
              <div className="mt-3">
                <ActionForm action={saveClass.bind(null, id, c.id)} submitLabel="Save changes">
                  <ClassFields c={c} manager={manager} />
                </ActionForm>
              </div>
            </details>
          </Card>
        ))}
        {!classes.length ? <p className="text-sm text-seedrix-black/55">No classes logged yet.</p> : null}
      </section>

      <section className="flex flex-col gap-2">
        <SectionTitle>Money in and out</SectionTitle>
        <Table>
          <thead>
            <tr>
              <Th>Date</Th>
              <Th>What</Th>
              <Th>Who</Th>
              <Th num>In</Th>
              <Th num>Out</Th>
            </tr>
          </thead>
          <tbody>
            {[
              ...pays.map((p) => ({ id: p.id, href: `/admin/payments/${p.id}`, on: p.paid_on, what: "Client payment", who: p.payer_name, in: p.amount, out: null, void: p.void })),
              ...outs.map((o) => ({ id: o.id, href: `/admin/payouts/${o.id}`, on: o.paid_on, what: PAYOUT_LABEL[o.type], who: o.payee, in: null, out: o.amount, void: o.void })),
            ]
              .sort((a, b) => a.on.localeCompare(b.on))
              .map((x) => (
                <tr key={x.id} className={x.void ? "text-seedrix-black/40 line-through" : ""}>
                  <Td>
                    {manager || x.in !== null ? (
                      <Link href={x.href} className="font-bold hover:underline">
                        {fmtDate(x.on)}
                      </Link>
                    ) : (
                      fmtDate(x.on)
                    )}
                  </Td>
                  <Td>{x.what}</Td>
                  <Td>{x.who ?? "—"}</Td>
                  <Td num>{x.in === null ? "" : <Money value={x.in} />}</Td>
                  <Td num>{x.out === null ? "" : <Money value={x.out} />}</Td>
                </tr>
              ))}
            {!pays.length && !outs.length ? (
              <tr>
                <Td colSpan={5} className="text-center text-seedrix-black/55">
                  Nothing recorded for this course.
                </Td>
              </tr>
            ) : null}
          </tbody>
        </Table>
      </section>

      {manager ? (
        <>
          <Card>
            <details>
              <summary className="cursor-pointer text-base font-bold text-seedrix-darkest">Edit enrolment</summary>
              <div className="mt-3">
                <ActionForm action={saveEnrolment.bind(null, id)} submitLabel="Save changes">
                  {pricing ? <EnrolmentFields e={e} students={students} teachers={teachers} staff={staff} pricing={pricing} /> : null}
                </ActionForm>
              </div>
            </details>
          </Card>
          <RowHistory supabase={supabase} table="enrolments" rowId={id} who={staffByUser(staff)} />
        </>
      ) : null}
    </>
  );
}
