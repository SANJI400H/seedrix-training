import Link from "next/link";
import { closeOutsideReport, reportOutsidePayment, settleOutsideReport } from "@/app/admin/actions/outside";
import { ActionForm, FieldError } from "@/components/portal/action-form";
import { Card, Empty, Field, Grid, Kpi, PageHeader, Pill, SectionTitle, inputCls, textareaCls } from "@/components/portal/ui";
import { unmatchedBankLines } from "@/lib/ledger/bank";
import { fmtDate, todayDubai } from "@/lib/ledger/dates";
import { aed, sum, toCents } from "@/lib/ledger/money";
import { requireOwner } from "@/lib/portal/auth";
import { byId, loadBankLines, loadInvoices, loadMatches, loadOutsideReports, loadStaff, loadStudents } from "@/lib/portal/data";
import { OUTSIDE_HOW_LABEL } from "@/lib/portal/types";

export const metadata = { title: "Paid outside the company" };
export const dynamic = "force-dynamic";

export default async function OutsidePage() {
  const { supabase } = await requireOwner();
  const [reports, students, staff, lines, matches, invoices] = await Promise.all([
    loadOutsideReports(supabase),
    loadStudents(supabase),
    loadStaff(supabase),
    loadBankLines(supabase),
    loadMatches(supabase),
    loadInvoices(supabase),
  ]);
  const studentById = byId(students);
  const staffById = byId(staff);
  const freeLines = unmatchedBankLines(lines, matches).filter((l) => l.amount > 0);
  const open = reports.filter((r) => !r.client_payment_id && !r.closed);
  const done = reports.filter((r) => r.client_payment_id || r.closed);

  return (
    <>
      <PageHeader
        title="Money paid outside the company"
        sub="Only you can see this page. A report never counts as money received, and no commission comes from it, until you match it to the bank statement."
      />
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <Kpi label="Not in the company account" value={sum(open.map((r) => r.amount))} tone={open.length ? "bad" : undefined} note={`${open.length} report(s)`} />
      </div>

      <section className="flex flex-col gap-2">
        <SectionTitle>Still outside the account</SectionTitle>
        {open.map((r) => {
          const candidates = freeLines.filter((l) => toCents(l.amount) === toCents(r.amount));
          const bills = invoices.filter((i) => i.kind === "bill" && i.student_id === r.student_id && (i.status === "issued" || i.status === "partial"));
          const who = (r.received_by_staff_id ? staffById.get(r.received_by_staff_id)?.full_name : null) ?? r.received_by;
          return (
            <Card key={r.id} className="border-red-300 bg-red-50">
              <div className="flex flex-wrap items-center gap-2">
                <Pill tone="bad">Not received</Pill>
                <b className="font-mono text-red-800">AED {aed(r.amount)}</b>
                <span className="text-sm">
                  {fmtDate(r.paid_on)}, {OUTSIDE_HOW_LABEL[r.how].toLowerCase()}, for{" "}
                  <Link href={`/admin/students/${r.student_id}`} className="font-bold underline">
                    {studentById.get(r.student_id)?.name ?? "student"}
                  </Link>
                  {r.payer_name ? `, paid by ${r.payer_name}` : ""}
                  {who ? `, received by ${who}` : ""}
                </span>
              </div>
              <p className="mt-2 whitespace-pre-wrap text-sm">{r.note}</p>
              <details className="mt-3">
                <summary className="cursor-pointer text-sm font-bold text-seedrix-dark-green">The money reached the company account</summary>
                <div className="mt-2">
                  {candidates.length ? (
                    <ActionForm action={settleOutsideReport.bind(null, r.id)} submitLabel="Match and record as received">
                      <Field label="Bank line" hint="Only unmatched money-in lines for exactly this amount are listed.">
                        <select className={inputCls} name="bank_line_id" required defaultValue="">
                          <option value="">Choose…</option>
                          {candidates.map((l) => (
                            <option key={l.id} value={l.id}>
                              {fmtDate(l.booked_on)} · {aed(l.amount)} · {l.description} · ref {l.ref}
                            </option>
                          ))}
                        </select>
                      </Field>
                      {bills.length ? (
                        <Field label="Pays an invoice?" hint="Leave empty to issue a receipt.">
                          <select className={inputCls} name="invoice_id" defaultValue="">
                            <option value="">No, issue a receipt</option>
                            {bills.map((b) => (
                              <option key={b.id} value={b.id}>
                                {b.invoice_number} · due AED {aed(b.total_aed - b.amount_paid)}
                              </option>
                            ))}
                          </select>
                        </Field>
                      ) : null}
                    </ActionForm>
                  ) : (
                    <p className="text-sm">
                      No unmatched bank line for exactly AED {aed(r.amount)}.{" "}
                      <Link href="/admin/bank" className="font-bold underline">
                        Import the latest statement
                      </Link>{" "}
                      first.
                    </p>
                  )}
                </div>
              </details>
              <details className="mt-2">
                <summary className="cursor-pointer text-sm font-bold text-seedrix-black/60">Close this report without the money</summary>
                <div className="mt-2">
                  <ActionForm action={closeOutsideReport.bind(null, r.id)} submitLabel="Close report" submitVariant="outline">
                    <Field label="Why?">
                      <input className={inputCls} name="closed_reason" required placeholder="Refunded to the parent / reported by mistake" />
                    </Field>
                  </ActionForm>
                </div>
              </details>
            </Card>
          );
        })}
        {!open.length ? (
          <Card>
            <Empty title="Nothing outside the account">Report it below if a client paid in cash or to a personal account.</Empty>
          </Card>
        ) : null}
      </section>

      <Card>
        <SectionTitle className="mb-3">Report money paid outside the company</SectionTitle>
        <ActionForm action={reportOutsidePayment} submitLabel="Save report" resetOnSuccess>
          <Grid>
            <Field label="Date it was paid">
              <input className={inputCls} type="date" name="paid_on" required defaultValue={todayDubai()} max={todayDubai()} />
              <FieldError name="paid_on" />
            </Field>
            <Field label="Amount (AED)">
              <input className={inputCls} type="number" name="amount" step="0.01" min="0.01" inputMode="decimal" required />
              <FieldError name="amount" />
            </Field>
            <Field label="Student">
              <select className={inputCls} name="student_id" required defaultValue="">
                <option value="">Choose a student…</option>
                {students
                  .filter((s) => s.status !== "archived")
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
              </select>
              <FieldError name="student_id" />
            </Field>
            <Field label="How it was paid">
              <select className={inputCls} name="how" required defaultValue="cash">
                <option value="cash">Cash</option>
                <option value="personal_account">To a personal account</option>
              </select>
            </Field>
            <Field label="Staff member who received it">
              <select className={inputCls} name="received_by_staff_id" defaultValue="">
                <option value="">Not staff / not known</option>
                {staff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.full_name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Someone else who received it">
              <input className={inputCls} name="received_by" />
            </Field>
            <Field label="Paid by">
              <input className={inputCls} name="payer_name" />
            </Field>
          </Grid>
          <Field label="Note (required)">
            <textarea className={textareaCls} name="note" required placeholder="What happened, who told you, and what was agreed" />
            <FieldError name="note" />
          </Field>
        </ActionForm>
      </Card>

      {done.length ? (
        <Card>
          <SectionTitle className="mb-2">Finished reports</SectionTitle>
          <ul className="divide-y divide-seedrix-darkest/10 text-sm">
            {done.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-2 py-2">
                <Pill tone={r.client_payment_id ? "good" : "muted"}>{r.client_payment_id ? "Matched to the bank" : "Closed"}</Pill>
                <span>
                  {fmtDate(r.paid_on)}, AED {aed(r.amount)}, {studentById.get(r.student_id)?.name}. {r.closed_reason ?? r.note}
                </span>
                {r.client_payment_id ? (
                  <Link href={`/admin/payments/${r.client_payment_id}`} className="font-bold text-seedrix-green underline">
                    Payment
                  </Link>
                ) : null}
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
    </>
  );
}
