import Link from "next/link";
import { Empty, Money, PageHeader, Pill, Table, Td, Th, inputCls, linkBtnOutline, linkBtnPrimary } from "@/components/portal/ui";
import { classUsage } from "@/lib/ledger/classes";
import { fmtDate } from "@/lib/ledger/dates";
import { isManager, requireStaff } from "@/lib/portal/auth";
import { byId, loadClasses, loadEnrolments, loadPayments, loadPayouts, loadStudents, loadTeachers } from "@/lib/portal/data";
import { enrolmentMoney } from "@/lib/portal/enrolments";
import { ENROLMENT_LABEL, ENROLMENT_STATUSES } from "@/lib/portal/types";
import { cn } from "@/lib/utils";

export const metadata = { title: "Enrolments" };
export const dynamic = "force-dynamic";

export default async function EnrolmentsPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; classes?: string }> }) {
  const { supabase, me } = await requireStaff();
  const manager = isManager(me.role);
  const sp = await searchParams;
  const [enrolments, students, teachers, payments, payouts, classes] = await Promise.all([
    loadEnrolments(supabase), loadStudents(supabase), loadTeachers(supabase), loadPayments(supabase), loadPayouts(supabase), loadClasses(supabase),
  ]);
  const byCourse = new Map<string, typeof classes>();
  for (const c of classes) byCourse.set(c.enrolment_id, [...(byCourse.get(c.enrolment_id) ?? []), c]);
  const st = byId(students);
  const te = byId(teachers);
  const q = (sp.q ?? "").toLowerCase();
  const rows = enrolments.filter((e) => {
    const s = st.get(e.student_id);
    const hay = [e.external_ref, e.course, s?.name, s?.payer_name, e.teacher_id ? te.get(e.teacher_id)?.name : ""].join(" ").toLowerCase();
    return (sp.classes !== "disputed" || !!byCourse.get(e.id)?.some((c) => c.status === "disputed")) && (!sp.status || e.status === sp.status) && (!q || hay.includes(q));
  });
  return (
    <>
      <PageHeader title="Enrolments" sub={`One row for each course sold or renewed · ${rows.length} shown`}>
        {manager ? (
          <Link href="/admin/enrolments/new" className={linkBtnPrimary}>
            New enrolment
          </Link>
        ) : null}
      </PageHeader>
      <form className="flex flex-wrap gap-2" method="get">
        <input name="q" defaultValue={sp.q} placeholder="Search student, course or teacher" aria-label="Search" className={cn(inputCls, "flex-[2_1_200px]")} />
        <select name="status" defaultValue={sp.status ?? ""} aria-label="Status" className={cn(inputCls, "flex-[1_1_130px]")}>
          <option value="">All statuses</option>
          {ENROLMENT_STATUSES.map((s) => (
            <option key={s} value={s}>
              {ENROLMENT_LABEL[s]}
            </option>
          ))}
        </select>
        <button className={linkBtnOutline} type="submit">
          Filter
        </button>
      </form>
      <Table>
        <thead>
          <tr>
            <Th>ID</Th>
            <Th>Student and course</Th>
            <Th>Teacher</Th>
            <Th>Status</Th>
            <Th num>Classes used</Th>
            <Th num>Left</Th>
            <Th num>Price</Th>
            <Th num>Received</Th>
            {manager ? (
              <>
                <Th num>Teacher pay</Th>
                <Th num>Commission</Th>
                <Th num>Left for Seedrix</Th>
              </>
            ) : null}
          </tr>
        </thead>
        <tbody>
          {rows.map((e) => {
            const m = enrolmentMoney(e, payments, payouts, byCourse.get(e.id) ?? []);
            const u = classUsage(byCourse.get(e.id) ?? [], e.classes);
            return (
              <tr key={e.id}>
                <Td className="whitespace-nowrap font-mono text-xs">{e.external_ref}</Td>
                <Td>
                  <Link href={`/admin/enrolments/${e.id}`} className="font-bold hover:underline">
                    {st.get(e.student_id)?.name}
                  </Link>
                  <div className="text-xs text-seedrix-black/55">
                    {[e.course, e.start_date ? fmtDate(e.start_date) : null].filter(Boolean).join(" · ")}
                  </div>
                </Td>
                <Td>{e.teacher_id ? te.get(e.teacher_id)?.name : "—"}</Td>
                <Td>
                  <Pill tone={e.status === "active" ? "good" : e.status === "unconfirmed" ? "warn" : "muted"}>{ENROLMENT_LABEL[e.status]}</Pill>
                </Td>
                <Td num>{u.used}{e.classes ? ` of ${e.classes}` : ""}</Td>
                <Td num className={u.left !== null && u.left < 0 ? "font-bold text-red-700" : ""}>{u.left ?? "—"}</Td>
                <Td num>{e.agreed_fee === null ? "—" : <Money value={e.agreed_fee} />}</Td>
                <Td num>
                  <Money value={m.received} />
                </Td>
                {manager ? (
                  <>
                    <Td num>{e.teacher_due === null ? "—" : <Money value={e.teacher_due} />}</Td>
                    <Td num>{e.commission_due === null ? "—" : <Money value={e.commission_due} />}</Td>
                    <Td num>{m.left === null ? "—" : <Money value={m.left} className={m.left < 0 ? "font-bold text-red-700" : ""} />}</Td>
                  </>
                ) : null}
              </tr>
            );
          })}
          {!rows.length ? (
            <tr>
              <Td colSpan={11}>
                <Empty title="No enrolments to show">Add a course, or import the master workbook.</Empty>
              </Td>
            </tr>
          ) : null}
        </tbody>
      </Table>
    </>
  );
}
