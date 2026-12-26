import Link from "next/link";
import { waLink } from "@/components/portal/bits";
import { Card, Empty, PageHeader, Pill, SectionTitle, Table, Td, Th, inputCls, linkBtnOutline } from "@/components/portal/ui";
import { renewalMessage } from "@/lib/classes/renewal-message";
import { fmtDate, todayDubai } from "@/lib/ledger/dates";
import { renewalReport, renewals, renewalsToAsk, type RenewalRow } from "@/lib/ledger/renewals";
import { isManager, requireStaff } from "@/lib/portal/auth";
import { byId, loadClasses, loadClients, loadEnrolments, loadStaff, loadStudents, loadTeachers } from "@/lib/portal/data";
import { cn } from "@/lib/utils";

export const metadata = { title: "Renewals" };
export const dynamic = "force-dynamic";

export default async function RenewalsPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  const { supabase, me } = await requireStaff();
  const sp = await searchParams;
  const range = { from: sp.from || undefined, to: sp.to || undefined };
  const manager = isManager(me.role);
  const [courses, classes, students, clients, teachers, staff] = await Promise.all([
    loadEnrolments(supabase),
    loadClasses(supabase),
    loadStudents(supabase),
    loadClients(supabase),
    loadTeachers(supabase),
    loadStaff(supabase),
  ]);
  const st = byId(students), cl = byId(clients), te = byId(teachers), sf = byId(staff);
  const all = renewals(courses, classes);
  const ask = renewalsToAsk(all, todayDubai());

  return (
    <>
      <PageHeader title="Renewals" sub="A course appears here after class 9 of 12, or three quarters of any other package, until the student has a new enrolment." />
      <section className="flex flex-col gap-2">
        <SectionTitle>Ask now ({ask.length})</SectionTitle>
        {ask.length ? (
          <Table>
            <thead>
              <tr>
                <Th>Student</Th>
                <Th>Course</Th>
                <Th>Teacher</Th>
                {manager ? <Th>Sales rep</Th> : null}
                <Th num>Classes used</Th>
                <Th>Since</Th>
                <Th>Contact</Th>
              </tr>
            </thead>
            <tbody>
              {ask.map(({ e, used, left, dueOn }) => {
                const s = st.get(e.student_id);
                const c = cl.get(s?.client_id ?? "");
                const wa = waLink(c?.whatsapp ?? c?.phone ?? s?.phone);
                return (
                  <tr key={e.id}>
                    <Td>
                      <Link href={`/admin/students/${e.student_id}`} className="font-bold hover:underline">
                        {s?.name ?? "?"}
                      </Link>
                      {c ? <div className="text-xs text-seedrix-black/60">{c.name}</div> : null}
                    </Td>
                    <Td>
                      <Link href={`/admin/enrolments/${e.id}`} className="hover:underline">
                        {e.course ?? "Course"}
                      </Link>
                    </Td>
                    <Td>{te.get(e.teacher_id ?? "")?.name ?? "—"}</Td>
                    {manager ? <Td>{sf.get(e.rep_id ?? "")?.full_name ?? "—"}</Td> : null}
                    <Td num>
                      {used}
                      {e.classes ? ` of ${e.classes}` : ""} {left !== null && left <= 0 ? <Pill tone="bad">None left</Pill> : null}
                    </Td>
                    <Td>{fmtDate(dueOn)}</Td>
                    <Td>
                      {wa ? (
                        <a
                          className="font-bold text-seedrix-green underline"
                          href={`${wa}?text=${encodeURIComponent(renewalMessage(c?.preferred_language === "English" ? "en" : "ar", used, e.classes))}`}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          WhatsApp
                        </a>
                      ) : (
                        "No phone"
                      )}
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        ) : (
          <Card>
            <Empty title="No renewals to ask about">This list fills from the class log, so keep the classes up to date.</Empty>
          </Card>
        )}
      </section>

      {manager ? (
        <>
          <form className="flex flex-wrap items-end gap-2" method="get">
            <label className="flex flex-col text-xs font-bold">
              Came up from
              <input type="date" name="from" defaultValue={sp.from} className={cn(inputCls, "w-44")} />
            </label>
            <label className="flex flex-col text-xs font-bold">
              To
              <input type="date" name="to" defaultValue={sp.to} className={cn(inputCls, "w-44")} />
            </label>
            <button type="submit" className={linkBtnOutline}>
              Apply
            </button>
          </form>
          <div className="grid gap-4 lg:grid-cols-2">
            <Report title="By teacher" rows={renewalReport(all, "teacher_id", range)} name={(id) => te.get(id)?.name ?? "No teacher"} />
            <Report title="By salesperson" rows={renewalReport(all, "rep_id", range)} name={(id) => sf.get(id)?.full_name ?? "No sales rep"} />
          </div>
        </>
      ) : null}
    </>
  );
}

function Report({ title, rows, name }: { title: string; rows: RenewalRow[]; name: (id: string) => string }) {
  return (
    <section className="flex flex-col gap-2">
      <SectionTitle>{title}</SectionTitle>
      <Table>
        <thead>
          <tr>
            <Th>Name</Th>
            <Th num>Came up</Th>
            <Th num>Renewed</Th>
            <Th num>Rate</Th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <Td className="font-bold">{name(r.id)}</Td>
              <Td num>{r.due}</Td>
              <Td num>{r.renewed}</Td>
              <Td num>{r.pct}%</Td>
            </tr>
          ))}
          {!rows.length ? (
            <tr>
              <Td colSpan={4} className="text-center text-seedrix-black/60">
                Nothing came up in this period.
              </Td>
            </tr>
          ) : null}
        </tbody>
      </Table>
    </section>
  );
}
