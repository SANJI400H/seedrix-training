"use client";

import * as React from "react";
import { ActionForm, FieldError } from "@/components/portal/action-form";
import { Field, Grid, inputCls } from "@/components/portal/ui";
import { aed } from "@/lib/ledger/money";
import { SALE_LABEL, keptPct, ruleOn, salePct, suggestSaleType, type PayRule, type SaleHistory, type SaleType } from "@/lib/ledger/pay-rules";
import { cardFee, previewSplit } from "@/lib/ledger/split";
import { KeptPill } from "@/components/portal/bits";
import type { ActionState } from "@/lib/portal/action-state";
import { METHOD_LABEL, NEW_PAYMENT_METHODS, OUTSIDE_ACCOUNT, methodChoices, type ClientPayment, type PaymentMethod } from "@/lib/portal/types";

export type StudentOption = {
  id: string;
  name: string;
  agreed_fee: number;
  paid: number;
  rep_id: string | null;
  payer_name: string | null;
  client_id: string | null;
};

export type OpenBill = { id: string; student_id: string; label: string; vat_rate: number };

export function PaymentForm({
  action,
  students,
  staff,
  oldPct,
  rules,
  history = [],
  vatRate = 0,
  refunded = 0,
  payment,
  defaultStudentId,
  defaultRepId,
  today,
  canAssign = true,
  openBills = [],
  defaultInvoiceId,
  enrolments = [],
}: {
  canAssign?: boolean;
  openBills?: OpenBill[];
  defaultInvoiceId?: string;
  enrolments?: Array<{ id: string; student_id: string; label: string; active: boolean }>;
  action: (prev: ActionState, fd: FormData) => Promise<ActionState>;
  students: StudentOption[];
  staff: Array<{ id: string; full_name: string }>;
  /** The rate for payments dated before the first pay rule. */
  oldPct: number;
  rules: PayRule[];
  /** Earlier payments that are not void, to suggest new client or renewal. */
  history?: SaleHistory[];
  /** VAT for a new receipt, 0 when VAT is off. */
  vatRate?: number;
  refunded?: number;
  payment?: ClientPayment;
  defaultStudentId?: string;
  defaultRepId?: string;
  today: string;
}) {
  const [amount, setAmount] = React.useState(payment ? String(payment.amount) : "");
  const [teacher, setTeacher] = React.useState(payment && !payment.teacher_share_pending ? String(payment.teacher_share) : "");
  const [studentId, setStudentId] = React.useState(payment?.student_id ?? defaultStudentId ?? "");
  const [method, setMethod] = React.useState<PaymentMethod>(payment?.method ?? "bank_transfer");
  const [repId, setRepId] = React.useState(payment?.rep_id ?? students.find((s) => s.id === defaultStudentId)?.rep_id ?? defaultRepId ?? "");
  // a rep can fix other details, but only the owner or an admin enters a missing share
  const shareLocked = !!payment?.teacher_share_pending && !canAssign;
  const [paidOn, setPaidOn] = React.useState(payment?.paid_on ?? today);
  const [saleChoice, setSaleChoice] = React.useState<SaleType | "">(payment?.sale_type ?? "");
  const [enrolmentId, setEnrolmentId] = React.useState<string | null>(payment?.enrolment_id ?? null);
  const [invoiceId, setInvoiceId] = React.useState(payment?.invoice_id ?? defaultInvoiceId ?? "");
  const [feeActual, setFeeActual] = React.useState(payment?.fee_actual != null ? String(payment.fee_actual) : "");
  const student = students.find((s) => s.id === studentId);
  const paidBefore = student ? student.paid - (payment && payment.student_id === student.id && !payment.void ? payment.amount : 0) : 0;
  const after = paidBefore + Number(amount || 0);
  const courses = enrolments.filter((e) => e.student_id === studentId);
  const activeCourses = courses.filter((e) => e.active);
  const enrolment = enrolmentId ?? (activeCourses.length === 1 ? activeCourses[0].id : "");
  const studentBills = openBills.filter((b) => b.student_id === studentId);
  // the same steps the database takes when it saves (009_pay_rules.sql)
  const rule = payment ? (rules.find((r) => r.id === payment.pay_rule_id) ?? null) : ruleOn(rules, paidOn);
  const suggested: SaleType =
    student && !payment
      ? suggestSaleType(
          { studentId, clientId: student.client_id, enrolmentId: enrolment || null, paidOn, agreedFee: student.agreed_fee, hasCourses: courses.length > 0 },
          history,
        )
      : "new";
  const sale = saleChoice || suggested;
  const pct = rule ? salePct(rule, sale) : payment ? payment.sales_pct : oldPct;
  const vat = !rule ? 0 : payment ? (payment.vat_rate ?? 0) : (studentBills.find((b) => b.id === invoiceId)?.vat_rate ?? vatRate);
  const amt = Number(amount || 0);
  const fee = !rule || method !== "card" ? 0 : feeActual !== "" ? Number(feeActual) : cardFee(amt, rule.card_fee_pct, rule.card_fee_fixed);
  const split = previewSplit(amt, Number(teacher || 0), pct, { vatRate: vat, fee, refunded });

  return (
    <ActionForm action={action} submitLabel={payment ? "Save changes" : "Save payment"}>
      <Grid>
        <Field label="Date received">
          <input className={inputCls} type="date" name="paid_on" required value={paidOn} onChange={(e) => setPaidOn(e.target.value)} max={today} />
        </Field>
        <Field label="Amount (AED)">
          <input
            className={inputCls}
            type="number"
            step="0.01"
            min="0.01"
            inputMode="decimal"
            name="amount"
            required
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
          <FieldError name="amount" />
        </Field>
      </Grid>
      <Field label="Student">
        <select
          className={inputCls}
          name="student_id"
          required
          value={studentId}
          onChange={(e) => {
            setStudentId(e.target.value);
            setEnrolmentId(null);
            setInvoiceId("");
            const s = students.find((x) => x.id === e.target.value);
            if (s?.rep_id && !payment) setRepId(s.rep_id);
          }}
        >
          <option value="">Choose a student…</option>
          {students.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
          {!payment ? <option value="__new">+ New student</option> : null}
        </select>
      </Field>
      {studentId === "__new" ? (
        <Grid>
          <Field label="New student name">
            <input className={inputCls} name="new_student_name" required />
            <FieldError name="new_student_name" />
          </Field>
          <Field label="Agreed course fee (AED)">
            <input className={inputCls} name="new_student_fee" type="number" step="0.01" min="0" inputMode="decimal" />
          </Field>
        </Grid>
      ) : null}
      {student ? (
        <div className="rounded-[8px] bg-seedrix-darkest/[0.04] px-3 py-2 text-sm">
          Agreed fee <b className="font-mono">{aed(student.agreed_fee)}</b> · paid before this{" "}
          <b className="font-mono">{aed(paidBefore)}</b> · after this{" "}
          <b className={`font-mono ${student.agreed_fee > 0 && after > student.agreed_fee + 0.004 ? "text-red-700" : ""}`}>{aed(after)}</b>
          {student.agreed_fee > 0 ? (
            <>
              {" "}
              · balance left <b className="font-mono">{aed(student.agreed_fee - after)}</b>
            </>
          ) : null}
        </div>
      ) : null}
      {courses.length ? (
        <Field label="For which enrolment" hint="The course or renewal this money pays for.">
          <select
            key={studentId}
            className={inputCls}
            name="enrolment_id"
            value={enrolment}
            onChange={(e) => setEnrolmentId(e.target.value)}
          >
            <option value="">Not known</option>
            {courses.map((e) => (
              <option key={e.id} value={e.id}>
                {e.label}
              </option>
            ))}
          </select>
        </Field>
      ) : null}
      <Grid>
        <Field label="Paid by (name on the transfer)">
          <input className={inputCls} name="payer_name" defaultValue={payment?.payer_name ?? student?.payer_name ?? ""} key={studentId} />
        </Field>
        <Field label="How">
          <select className={inputCls} name="method" value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
            {methodChoices(NEW_PAYMENT_METHODS, payment?.method).map((m) => (
              <option key={m} value={m}>
                {METHOD_LABEL[m]}
              </option>
            ))}
          </select>
          <FieldError name="method" />
        </Field>
      </Grid>
      {OUTSIDE_ACCOUNT.includes(method) ? (
        <div className="rounded-[8px] border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          This money did not go into the company account. It will be flagged on the dashboard until it is deposited and
          matched.
        </div>
      ) : null}
      {method === "staff" ? (
        <Field label="Which staff member received it?">
          <select className={inputCls} name="received_by_staff_id" defaultValue={payment?.received_by_staff_id ?? ""} required>
            <option value="">Choose…</option>
            {staff.map((s) => (
              <option key={s.id} value={s.id}>
                {s.full_name}
              </option>
            ))}
          </select>
          <FieldError name="received_by_staff_id" />
        </Field>
      ) : null}
      {studentBills.length ? (
        <Field label="Paying an invoice?" hint="Link it so the invoice shows paid / partly paid. Leave empty to issue a receipt.">
          <select className={inputCls} name="invoice_id" value={invoiceId} onChange={(e) => setInvoiceId(e.target.value)}>
            <option value="">No — issue a new receipt</option>
            {studentBills.map((b) => (
              <option key={b.id} value={b.id}>
                {b.label}
              </option>
            ))}
          </select>
        </Field>
      ) : null}
      {rule && canAssign ? (
        <Grid>
          <Field label="New client or renewal" hint={payment ? "A change is saved in the activity log." : `From the client's history this looks like: ${SALE_LABEL[suggested].toLowerCase()}.`}>
            <select className={inputCls} name="sale_type" value={saleChoice} onChange={(e) => setSaleChoice(e.target.value as SaleType | "")}>
              {payment ? null : <option value="">Work it out from the history</option>}
              <option value="new">New client ({rule.new_pct}%)</option>
              <option value="renewal">Renewal ({rule.renewal_pct}%)</option>
            </select>
          </Field>
          {method === "card" ? (
            <Field label="Real payment fee (AED)" hint={`Leave empty to use the estimate, AED ${aed(cardFee(amt, rule.card_fee_pct, rule.card_fee_fixed))}.`}>
              <input className={inputCls} type="number" step="0.01" min="0" inputMode="decimal" name="fee_actual" value={feeActual} onChange={(e) => setFeeActual(e.target.value)} />
            </Field>
          ) : null}
        </Grid>
      ) : null}
      <Grid>
        {canAssign ? (
          <Field label="Sales rep">
            <select className={inputCls} name="rep_id" value={repId} onChange={(e) => setRepId(e.target.value)}>
              <option value="">—</option>
              {staff.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.full_name}
                </option>
              ))}
            </select>
          </Field>
        ) : null}
        <Field label="Bank reference (optional)">
          <input className={inputCls} name="bank_ref" defaultValue={payment?.bank_ref ?? ""} inputMode="numeric" />
        </Field>
      </Grid>
      {shareLocked ? (
        <div className="rounded-[8px] border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          Teacher share needed. The owner or an admin enters it, and commission is worked out after that.
        </div>
      ) : (
        <>
      <Field label="Teacher's share of this payment (AED)" hint="Commission and Seedrix's share are worked out from what is left.">
        <input
          className={inputCls}
          type="number"
          step="0.01"
          min="0"
          inputMode="decimal"
          name="teacher_share"
          required
          value={teacher}
          onChange={(e) => setTeacher(e.target.value)}
        />
        <FieldError name="teacher_share" />
      </Field>
      <div className="grid grid-cols-3 gap-2 rounded-[8px] bg-seedrix-darkest/[0.04] p-3 text-xs">
        {split.error === null ? (
          <>
            <div>
              Teacher
              <b className="block font-mono text-base">{aed(split.teacherShare)}</b>
            </div>
            <div>
              Commission {pct}%<b className="block font-mono text-base">{aed(split.commission)}</b>
            </div>
            <div>
              Seedrix<b className="block font-mono text-base">{aed(split.academy)}</b>
            </div>
            {split.vat || split.fee || split.reversed ? (
              <div className="col-span-3">
                {[split.vat ? `VAT ${aed(split.vat)}` : "", split.fee ? `payment fee ${aed(split.fee)}${feeActual === "" ? " (estimate)" : ""}` : "", split.reversed ? `commission taken back by a refund ${aed(split.reversed)}` : ""].filter(Boolean).join(", ")}
              </div>
            ) : null}
            {teacher !== "" ? (
              <div className="col-span-3">
                <KeptPill pct={keptPct({ amount: split.amount, vat_amount: split.vat, academy: split.academy })} />
              </div>
            ) : null}
          </>
        ) : (
          <div className="col-span-3 text-sm font-bold text-red-700">{amount ? split.error : "Enter the amount to see the split."}</div>
        )}
      </div>
      {payment?.commission_fixed !== null && payment?.commission_fixed !== undefined ? (
        <p className="text-sm text-seedrix-black/60">
          This payment keeps the commission agreed at the time: AED {aed(payment.commission_fixed)}. Changing the amount or the teacher&apos;s share recalculates
          it at {pct}%.
        </p>
      ) : null}
        </>
      )}
      <Field label="Note">
        <input className={inputCls} name="note" defaultValue={payment?.note ?? ""} placeholder="e.g. 12 classes, renewal, 2 of 3 instalments" />
      </Field>
    </ActionForm>
  );
}
