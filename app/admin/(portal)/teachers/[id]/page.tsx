/* eslint-disable @next/next/no-img-element -- signed Storage URLs are short-lived; next/image adds nothing here */
import Link from "next/link";
import { notFound } from "next/navigation";
import { saveTeacher, uploadTeacherPhoto } from "@/app/admin/actions/teachers";
import { payClasses } from "@/app/admin/actions/classes";
import { ActionForm } from "@/components/portal/action-form";
import { DocumentsCard } from "@/components/portal/documents-card";
import { OnboardingCard } from "@/components/portal/onboarding-card";
import { TeacherFields } from "@/components/portal/teacher-fields";
import { Card, Field, Grid, Kpi, Money, PageHeader, Pill, SectionTitle, Table, Td, Th, inputCls } from "@/components/portal/ui";
import { permitState } from "@/lib/documents/kinds";
import { classPay, payableClasses } from "@/lib/ledger/classes";
import { fmtDate, todayDubai } from "@/lib/ledger/dates";
import { sum } from "@/lib/ledger/money";
import { isManager, requireStaff } from "@/lib/portal/auth";
import { teacherPhotoUrl } from "@/lib/portal/storage";
import { loadDocuments, loadEnrolments, loadStaff, loadStudents, staffByUser } from "@/lib/portal/data";
import type { ClassLog, ClientPayment, Payout, Student, Teacher, TeacherPublic } from "@/lib/portal/types";

export const dynamic = "force-dynamic";

export default async function TeacherPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, me } = await requireStaff();
  const manager = isManager(me.role);
  const [{ data: pub }, { data: priv }, { data: studs }] = await Promise.all([
    supabase.from("teachers_public").select("*").eq("id", id).maybeSingle(),
    manager ? supabase.from("teachers").select("*").eq("id", id).maybeSingle() : Promise.resolve({ data: null }),
    supabase.from("students").select("*").eq("teacher_id", id).neq("status", "archived").order("name"),
  ]);
  if (!pub) notFound();
  const t = pub as TeacherPublic;
  const full = priv as Teacher | null;
  const students = (studs ?? []) as Student[];
  const photo = await teacherPhotoUrl(t.photo_path);

  const [{ docs, views }, who] = manager ? await Promise.all([loadDocuments(supabase, { teacher_id: id }), loadStaff(supabase).then(staffByUser)]) : [{ docs: [], views: [] }, new Map<string, string>()];
  const permit = permitState(full?.permit_expires_on, todayDubai());
  let payable: Array<ClassLog & { label: string }> = [];
  let unpriced: Array<ClassLog & { label: string }> = [];
  let owed: { due: number; paid: number; payouts: Payout[] } | null = null;
  if (manager) {
    const ids = students.map((s) => s.id);
    const [{ data: pays }, { data: outs }] = await Promise.all([
      ids.length ? supabase.from("client_payments").select("*").in("student_id", ids).eq("void", false) : Promise.resolve({ data: [] }),
      supabase.from("payouts").select("*").eq("teacher_id", id).eq("void", false).order("paid_on", { ascending: false }),
    ]);
    const [{ data: cls }, enrolments, allStudents] = await Promise.all([
      supabase.from("classes").select("*").eq("teacher_id", id).eq("status", "confirmed").is("payout_id", null).order("held_on"),
      loadEnrolments(supabase),
      loadStudents(supabase),
    ]);
    const labelled = ((cls ?? []) as ClassLog[]).map((c) => {
      const e = enrolments.find((x) => x.id === c.enrolment_id);
      return { ...c, label: `${allStudents.find((s) => s.id === e?.student_id)?.name ?? "Student"}, ${e?.course ?? "course"}` };
    });
    payable = payableClasses(labelled, id);
    unpriced = labelled.filter((c) => c.teacher_pay === null);
    const payouts = ((outs ?? []) as Payout[]).map((o) => ({ ...o, amount: Number(o.amount) }));
    owed = {
      due: sum(((pays ?? []) as ClientPayment[]).map((p) => Number(p.teacher_share))),
      paid: sum(payouts.map((o) => o.amount)),
      payouts,
    };
  }

  const facts: Array<[string, string | null]> = [
    ["Subjects", t.subjects],
    ["Curricula", t.curricula],
    ["Grades", t.grade_range],
    ["Emirate / areas", [t.emirate, t.areas].filter(Boolean).join(" · ")],
    ["Delivery", t.delivery_modes],
    ["Languages", t.languages],
    ["Nationality", t.nationality],
    ["Availability", t.availability],
  ];

  return (
    <>
      <PageHeader title={t.name} sub={<span className="flex flex-wrap gap-2"><Pill tone={t.status === "active" ? "good" : t.status === "onboarding" ? "warn" : "muted"}>{t.status}</Pill>{permit ? <Pill tone={permit.tone}>{permit.text}</Pill> : null}</span>} />
      <div className="grid gap-4 lg:grid-cols-[1fr_1fr]">
        <Card className="flex flex-col gap-3 sm:flex-row">
          {photo ? (
            <img src={photo} alt={`Photo of ${t.name}`} className="h-28 w-28 shrink-0 rounded-[12px] object-cover" />
          ) : (
            <div className="flex h-28 w-28 shrink-0 items-center justify-center rounded-[12px] bg-seedrix-darkest/5 text-3xl font-bold text-seedrix-black/30">
              {t.name.slice(0, 1).toUpperCase()}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
              {facts.map(([k, v]) => (
                <div key={k} className="contents">
                  <dt className="text-seedrix-black/55">{k}</dt>
                  <dd className="min-w-0 break-words">{v || "—"}</dd>
                </div>
              ))}
            </dl>
            {t.bio ? <p className="mt-2 whitespace-pre-wrap text-sm">{t.bio}</p> : null}
          </div>
        </Card>
        <Card>
          <SectionTitle className="mb-2">Current students{manager ? "" : " (yours)"}</SectionTitle>
          <ul className="flex flex-col gap-1 text-sm">
            {students.map((s) => (
              <li key={s.id} className="flex flex-wrap justify-between gap-2">
                <Link className="font-bold hover:underline" href={`/admin/students/${s.id}`}>
                  {s.name}
                </Link>
                <span className="text-seedrix-black/60">{s.schedule ?? "no schedule"}</span>
              </li>
            ))}
            {!students.length ? <li className="text-seedrix-black/55">None.</li> : null}
          </ul>
        </Card>
      </div>

      {manager && full && owed ? (
        <>
          <Card className="border-red-200">
            <SectionTitle className="mb-2 text-red-800">Private — owner / admin only</SectionTitle>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm sm:grid-cols-[auto_1fr_auto_1fr]">
              {(
                [
                  ["Phone", full.phone],
                  ["Email", full.email],
                  ["Pay rate", full.rate_aed ? `AED ${full.rate_aed}${full.pay_unit ? ` per ${full.pay_unit}` : ""}` : full.rate_note],
                  ["Rating", full.rating !== null ? `${full.rating} / 5` : null],
                  ["Bank", full.bank_name],
                  ["IBAN", full.iban],
                  ["Permit expires", full.permit_expires_on ? fmtDate(full.permit_expires_on) : null],
                ] as Array<[string, string | null]>
              ).map(([k, v]) => (
                <div key={k} className="contents">
                  <dt className="text-seedrix-black/55">{k}</dt>
                  <dd className="min-w-0 break-words">{v || "—"}</dd>
                </div>
              ))}
            </dl>
            {full.notes ? <p className="mt-2 whitespace-pre-wrap text-sm text-seedrix-black/70">{full.notes}</p> : null}
          </Card>
          <DocumentsCard teacherId={id} docs={docs} views={views} who={who} />
          <OnboardingCard entity="teachers" id={id} row={full} isOwner={me.role === "owner"} />
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <Kpi label="Teacher share due" value={owed.due} note="On payments from current students. It can be paid once the classes are confirmed." />
            <Kpi label="Paid to teacher" value={owed.paid} />
            <Kpi hero label="Owed to teacher" value={Math.round((owed.due - owed.paid) * 100) / 100} />
          </div>
          <Card>
            <SectionTitle className="mb-1">Pay for confirmed classes</SectionTitle>
            {payable.length ? (
              <ActionForm action={payClasses.bind(null, id)} submitLabel={me.role === "owner" ? "Record payout" : "Ask the owner to approve"}>
                <p className="text-sm text-seedrix-black/60">
                  All {payable.length} confirmed classes come to AED <Money value={classPay(payable)} />. Untick any you are not paying now. One payout can cover several students, so it matches one bank transfer.
                </p>
                <div className="grid max-h-80 gap-1 overflow-y-auto">
                  {payable.map((c) => (
                    <label key={c.id} className="flex min-h-8 items-center gap-2 text-sm">
                      <input type="checkbox" name="class_ids" value={c.id} defaultChecked className="h-4 w-4" />
                      <span className="w-24 shrink-0">{fmtDate(c.held_on)}</span>
                      <span className="min-w-0 flex-1 truncate">{c.label}</span>
                      <Money value={c.teacher_pay} />
                    </label>
                  ))}
                </div>
                <Grid cols={3}>
                  <Field label="Date sent">
                    <input className={inputCls} type="date" name="paid_on" required max={todayDubai()} defaultValue={todayDubai()} />
                  </Field>
                  <Field label="Bank reference">
                    <input className={inputCls} name="bank_ref" />
                  </Field>
                  <Field label="Note">
                    <input className={inputCls} name="note" placeholder="e.g. December classes" />
                  </Field>
                </Grid>
                {me.role !== "owner" ? (
                  <Field label="Reason, for the owner">
                    <input className={inputCls} name="approval_reason" required maxLength={1000} />
                  </Field>
                ) : null}
              </ActionForm>
            ) : (
              <p className="text-sm text-seedrix-black/60">No confirmed classes are waiting to be paid. A class can be paid once the parent confirms it, or the owner confirms it with a note.</p>
            )}
            {unpriced.length ? (
              <div className="mt-3 rounded-[8px] border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                <b>
                  {unpriced.length} confirmed class{unpriced.length > 1 ? "es have" : " has"} no pay amount
                </b>
                , because no rate applies on that date or the class type is not set. The owner can type the amount on the class.
                <ul className="mt-1 flex flex-col gap-1">
                  {unpriced.map((c) => (
                    <li key={c.id}>
                      <Link className="font-bold underline" href={`/admin/enrolments/${c.enrolment_id}`}>
                        {fmtDate(c.held_on)}, {c.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </Card>
          <Table>
            <thead>
              <tr>
                <Th>Paid on</Th>
                <Th>Note</Th>
                <Th num>Amount</Th>
              </tr>
            </thead>
            <tbody>
              {owed.payouts.map((o) => (
                <tr key={o.id}>
                  <Td>
                    <Link href={`/admin/payouts/${o.id}`} className="font-bold hover:underline">
                      {fmtDate(o.paid_on)}
                    </Link>
                  </Td>
                  <Td>{o.note ?? "—"}</Td>
                  <Td num>
                    <Money value={o.amount} />
                  </Td>
                </tr>
              ))}
              {!owed.payouts.length ? (
                <tr>
                  <Td colSpan={3} className="text-center text-seedrix-black/55">
                    No payouts recorded for this teacher.
                  </Td>
                </tr>
              ) : null}
            </tbody>
          </Table>
          <Card>
            <details>
              <summary className="cursor-pointer text-base font-bold text-seedrix-darkest">Edit teacher</summary>
              <div className="mt-3 flex flex-col gap-4">
                <ActionForm action={uploadTeacherPhoto.bind(null, id)} submitLabel="Upload photo" submitVariant="outline" resetOnSuccess>
                  <Field label="Photo (private; JPG/PNG/WebP, under 800 KB)">
                    <input type="file" name="photo" accept="image/jpeg,image/png,image/webp" className="text-sm" />
                  </Field>
                </ActionForm>
                <ActionForm action={saveTeacher.bind(null, id)} submitLabel="Save teacher">
                  <TeacherFields t={full} />
                </ActionForm>
              </div>
            </details>
          </Card>
        </>
      ) : null}
    </>
  );
}
