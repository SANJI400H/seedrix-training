import Link from "next/link";
import { notFound } from "next/navigation";
import { saveEnrolment } from "@/app/admin/actions/enrolments";
import { ActionForm } from "@/components/portal/action-form";
import { ClassSection } from "@/components/portal/class-section";
import { EnrolmentFields } from "@/components/portal/enrolment-fields";
import { RowHistory } from "@/components/portal/row-history";
import { Card, Kpi, Money, PageHeader, Pill, SectionTitle, Table, Td, Th } from "@/components/portal/ui";
import { classMessage, classUrl } from "@/lib/classes/link";
import { fmtDate } from "@/lib/ledger/dates";
import { isManager, requireStaff } from "@/lib/portal/auth";
import { loadClasses, loadClients, loadEnrolments, loadPayments, loadPayouts, loadPricing, loadStaff, loadStudents, loadTeachers, staffByUser } from "@/lib/portal/data";
import { enrolmentMoney } from "@/lib/portal/enrolments";
import { publicOrigin } from "@/lib/site-url";
import { ENROLMENT_LABEL, PAYOUT_LABEL, type ClassLink } from "@/lib/portal/types";

export const dynamic = "force-dynamic";

export default async function EnrolmentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, me } = await requireStaff();
  const manager = isManager(me.role);
  const [enrolments, students, teachers, staff, payments, payouts, allClasses, pricing, clients, { data: linkRows }] = await Promise.all([
    loadEnrolments(supabase), loadStudents(supabase), loadTeachers(supabase), loadStaff(supabase),
    loadPayments(supabase), loadPayouts(supabase), loadClasses(supabase),
    manager ? loadPricing(supabase) : null,
    loadClients(supabase),
    supabase.from("class_links").select("*").eq("enrolment_id", id).eq("cancelled", false).gt("expires_at", new Date().toISOString()).order("created_at", { ascending: false }).limit(1),
  ]);
  const e = enrolments.find((x) => x.id === id);
  if (!e) notFound();
  const student = students.find((s) => s.id === e.student_id);
  const teacher = teachers.find((t) => t.id === e.teacher_id);
  const m = enrolmentMoney(e, payments, payouts, allClasses);
  const pays = payments.filter((p) => p.enrolment_id === id);
  const outs = payouts.filter((o) => o.enrolment_id === id);
  const classes = allClasses.filter((c) => c.enrolment_id === id);
  const client = clients.find((c) => c.id === student?.client_id);
  const link = ((linkRows ?? []) as ClassLink[])[0] ?? null;
  const url = link ? classUrl(publicOrigin(), link.locale, link.token) : null;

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
            <Kpi label="Teacher pay agreed" value={e.teacher_due ?? 0} note={<>AED <Money value={m.teacherPaid} /> paid so far</>} />
            <Kpi label="Left for Seedrix" value={m.left ?? 0} tone={(m.left ?? 0) < 0 ? "bad" : undefined} note={m.left === null ? "Teacher pay not known yet" : "After teacher pay, commission and refunds"} />
          </>
        ) : null}
      </div>
      {e.notes ? <Card className="whitespace-pre-wrap text-sm">{e.notes}</Card> : null}

      <ClassSection
        e={e}
        classes={classes}
        link={link}
        url={url}
        role={me.role}
        phone={client?.whatsapp ?? client?.phone ?? student?.phone ?? null}
        message={url && link ? classMessage(link.locale, url) : ""}
      />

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
