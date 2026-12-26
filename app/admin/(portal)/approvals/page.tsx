import Link from "next/link";
import { decideApproval } from "@/app/admin/actions/approvals";
import { ActionForm } from "@/components/portal/action-form";
import { Card, Empty, Field, PageHeader, Pill, SectionTitle, inputCls } from "@/components/portal/ui";
import { fmtDate, fmtDateTime } from "@/lib/ledger/dates";
import { aed } from "@/lib/ledger/money";
import { CLASS_TYPE_LABEL } from "@/lib/ledger/pay-rules";
import { requireManager } from "@/lib/portal/auth";
import { byId, loadApprovals, loadEnrolments, loadLedger, loadPriceList, staffByUser } from "@/lib/portal/data";
import { enrolmentLabel } from "@/lib/portal/enrolments";
import { APPROVAL_LABEL, PAYOUT_LABEL, type Approval } from "@/lib/portal/types";

export const metadata = { title: "Approvals" };
export const dynamic = "force-dynamic";

const STATUS = { waiting: ["Waiting", "warn"], approved: ["Approved", "good"], rejected: ["Refused", "bad"], cancelled: ["Taken back", "muted"] } as const;
const HIDE = new Set(["overpay_confirmed", "method", "type"]);
const MONEY = new Set(["amount", "agreed_fee", "teacher_due", "commission_due", "rate_aed"]);

export default async function ApprovalsPage() {
  const { supabase, me } = await requireManager();
  const owner = me.role === "owner";
  const [rows, ledger, enrolments, prices] = await Promise.all([loadApprovals(supabase), loadLedger(supabase), loadEnrolments(supabase), loadPriceList(supabase)]);
  const who = staffByUser(ledger.staff);
  const names: Record<string, Map<string, string>> = {
    student_id: new Map(ledger.students.map((s) => [s.id, s.name])),
    teacher_id: new Map(ledger.teachers.map((t) => [t.id, t.name])),
    staff_id: new Map(ledger.staff.map((s) => [s.id, s.full_name])),
    rep_id: new Map(ledger.staff.map((s) => [s.id, s.full_name])),
    package_code: new Map(prices.map((p) => [p.code, `${p.name}, AED ${aed(p.price_aed)}`])),
    class_type: new Map(Object.entries(CLASS_TYPE_LABEL)),
    enrolment_id: new Map(enrolments.map((e) => [e.id, enrolmentLabel(e, ledger.students)])),
    client_payment_id: new Map(ledger.payments.map((p) => [p.id, `${ledger.students.find((s) => s.id === p.student_id)?.name ?? "Client"}, AED ${aed(p.amount)} on ${fmtDate(p.paid_on)}`])),
  };
  const show = (k: string, v: unknown) => {
    if (v === null || v === undefined || v === "") return "empty";
    if (k === "classes" && Array.isArray(v)) return `${v.length} confirmed class(es)`;
    if (names[k]) return names[k].get(String(v)) ?? "?";
    if (MONEY.has(k)) return `AED ${aed(Number(v))}`;
    if (/_date$|_on$/.test(k)) return fmtDate(String(v));
    return typeof v === "boolean" ? (v ? "yes" : "no") : String(v);
  };
  const about = (a: Approval): { text: string; href: string | null } => {
    if (a.target_table === "teachers" && a.target_id) return { text: names.teacher_id.get(a.target_id) ?? "Teacher", href: `/admin/teachers/${a.target_id}` };
    if (a.target_table === "enrolments" && a.target_id) return { text: names.enrolment_id.get(a.target_id) ?? "Enrolment", href: `/admin/enrolments/${a.target_id}` };
    if (a.target_table === "payouts" && a.target_id) {
      const o = byId(ledger.payouts).get(a.target_id);
      return { text: o ? `${PAYOUT_LABEL[o.type]} to ${o.payee}, AED ${aed(o.amount)}` : "Payout", href: `/admin/payouts/${a.target_id}` };
    }
    if (a.target_table === "classes") return { text: names.teacher_id.get(String(a.payload.teacher_id)) ?? "Teacher", href: `/admin/teachers/${a.payload.teacher_id}` };
    return { text: String(a.payload.name ?? a.payload.payee ?? names.student_id.get(String(a.payload.student_id)) ?? "New record"), href: null };
  };
  const waiting = rows.filter((r) => r.status === "waiting");
  const done = rows.filter((r) => r.status !== "waiting").slice(0, 50);

  const card = (a: Approval) => {
    const t = about(a);
    const fields = Object.keys(a.payload).filter((k) => !HIDE.has(k) && (a.before || (a.payload[k] !== null && a.payload[k] !== "")));
    return (
      <Card key={a.id} className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <Pill tone={STATUS[a.status][1]}>{STATUS[a.status][0]}</Pill>
          <b>{APPROVAL_LABEL[a.kind]}</b>
          {t.href ? (
            <Link href={t.href} className="font-bold text-seedrix-green underline">
              {t.text}
            </Link>
          ) : (
            <span>{t.text}</span>
          )}
          <span className="text-seedrix-black/60">
            asked by {who.get(a.requested_by) ?? "?"}, {fmtDateTime(a.created_at)}
          </span>
        </div>
        <p className="text-sm">
          <b>Reason:</b> {a.reason}
        </p>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
          {fields.map((k) => (
            <div key={k} className="contents">
              <dt className="text-seedrix-black/60">{k.replace(/_id$/, "").replace(/_/g, " ").replace("aed", "(AED)").replace("iban", "IBAN")}</dt>
              <dd className="min-w-0 break-words">
                {a.before ? (
                  <>
                    <span className="text-seedrix-black/60 line-through">{show(k, a.before[k])}</span> <b>{show(k, a.payload[k])}</b>
                  </>
                ) : (
                  show(k, a.payload[k])
                )}
              </dd>
            </div>
          ))}
        </dl>
        {a.status !== "waiting" ? (
          <p className="text-sm text-seedrix-black/60">
            {who.get(a.decided_by ?? "") ?? "?"}, {fmtDateTime(a.decided_at)}
            {a.decision_note ? `: ${a.decision_note}` : ""}
          </p>
        ) : owner ? (
          <div className="grid gap-3 border-t border-seedrix-darkest/10 pt-3 sm:grid-cols-2">
            <ActionForm action={decideApproval.bind(null, a.id, false)} submitLabel="Refuse" submitVariant="outline">
              <Field label="Why not">
                <input className={inputCls} name="note" required maxLength={1000} />
              </Field>
            </ActionForm>
            <ActionForm action={decideApproval.bind(null, a.id, true)} submitLabel="Approve and save">
              <Field label="Note (optional)">
                <input className={inputCls} name="note" maxLength={1000} />
              </Field>
            </ActionForm>
          </div>
        ) : a.requested_by === me.staff.user_id ? (
          <ActionForm action={decideApproval.bind(null, a.id, false)} submitLabel="Take back" submitVariant="outline">
            <span />
          </ActionForm>
        ) : null}
      </Card>
    );
  };

  return (
    <>
      <PageHeader
        title="Approvals"
        sub={owner ? "Discounts, refunds, payouts, new teachers, pay rates and bank details that your team asked for. Nothing changes until you approve it." : "What you and the other admins sent to the owner."}
      />
      <section className="flex flex-col gap-3">
        <SectionTitle>Waiting ({waiting.length})</SectionTitle>
        {waiting.length ? waiting.map(card) : <Card><Empty title="Nothing is waiting">Requests appear here when an admin asks for one.</Empty></Card>}
      </section>
      {done.length ? (
        <section className="flex flex-col gap-3">
          <SectionTitle>Decided</SectionTitle>
          {done.map(card)}
        </section>
      ) : null}
    </>
  );
}
