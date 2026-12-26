"use client";

import * as React from "react";
import { KeptPill } from "@/components/portal/bits";
import { Field, Grid, inputCls, textareaCls } from "@/components/portal/ui";
import { fromCents, toCents, aed } from "@/lib/ledger/money";
import { CLASS_TYPES, CLASS_TYPE_LABEL, packageShare, rateOn, type ClassType, type PayRule, type PriceItem, type TeacherRate } from "@/lib/ledger/pay-rules";
import {
  DELIVERY_LABEL, DELIVERY_MODES, ENROLMENT_LABEL, ENROLMENT_STATUSES,
  type Enrolment, type Staff, type Student, type TeacherPublic,
} from "@/lib/portal/types";

/** Prices, rates and rules the form uses to suggest teacher pay and show what Seedrix keeps. */
export type EnrolmentPricing = {
  prices: PriceItem[];
  rates: TeacherRate[];
  rule: PayRule | null;
  steps: Array<{ teacher_id: string; step: number }>;
  vatRate: number;
  today: string;
};

export function EnrolmentFields({
  e, students, teachers, staff, defaultStudentId, pricing,
}: {
  pricing: EnrolmentPricing;
  e?: Enrolment;
  students: Student[];
  teachers: TeacherPublic[];
  staff: Staff[];
  defaultStudentId?: string;
}) {
  const money = { className: inputCls, type: "number", step: "0.01", min: "0", inputMode: "decimal" } as const;
  const { prices, rates, rule, steps, vatRate, today } = pricing;
  const [teacherId, setTeacherId] = React.useState(e?.teacher_id ?? "");
  const [code, setCode] = React.useState(e?.package_code ?? "");
  const [type, setType] = React.useState<ClassType | "">(e?.class_type ?? "");
  const [classes, setClasses] = React.useState(e?.classes ? String(e.classes) : "");
  const [price, setPrice] = React.useState(e?.agreed_fee != null ? String(e.agreed_fee) : "");
  const [teacherPay, setTeacherPay] = React.useState(e?.teacher_due != null ? String(e.teacher_due) : "");
  const offered = prices.filter((p) => (p.confirmed && p.on_sale) || p.code === e?.package_code);
  const step = steps.find((s) => s.teacher_id === teacherId)?.step ?? 1;
  const rate = type ? rateOn(rates, type, step, today) : null;
  const n = Number(classes || 0);
  const suggestedPay = rate !== null && n > 0 ? fromCents(toCents(rate) * n) : null;
  const kept = (pct: number) => {
    const perClass = teacherPay !== "" ? Number(teacherPay) : suggestedPay;
    if (!rule || !Number(price) || perClass === null) return null;
    return packageShare({ price: Number(price), classes: 1, rate: perClass, pct, vatRate });
  };
  const [asNew, asRenewal] = rule ? [kept(rule.new_pct), kept(rule.renewal_pct)] : [null, null];

  function choosePackage(c: string) {
    setCode(c);
    const p = prices.find((x) => x.code === c);
    if (!p) return;
    setType(p.class_type);
    setClasses(p.classes ? String(p.classes) : "");
    setPrice(String(p.price_aed));
  }

  return (
    <>
      <Grid>
        <Field label="Package" hint="Fills in the class type, number of classes and price.">
          <select className={inputCls} name="package_code" value={code} onChange={(ev) => choosePackage(ev.target.value)}>
            <option value="">No package</option>
            {offered.map((p) => (
              <option key={p.code} value={p.code}>
                {p.name}, AED {aed(p.price_aed)}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Class type" hint="Decides the teacher's pay for each class.">
          <select className={inputCls} name="class_type" value={type} onChange={(ev) => setType(ev.target.value as ClassType | "")}>
            <option value="">Not set</option>
            {CLASS_TYPES.map((t) => (
              <option key={t} value={t}>
                {CLASS_TYPE_LABEL[t]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Student">
          <select className={inputCls} name="student_id" required defaultValue={e?.student_id ?? defaultStudentId ?? ""}>
            <option value="">Choose…</option>
            {students.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Course">
          <input className={inputCls} name="course" required defaultValue={e?.course ?? ""} placeholder="English, 12 classes" />
        </Field>
        <Field label="Teacher">
          <select className={inputCls} name="teacher_id" value={teacherId} onChange={(ev) => setTeacherId(ev.target.value)}>
            <option value="">Not decided</option>
            {teachers
              .filter((t) => t.active || t.id === e?.teacher_id)
              .map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                  {t.emirate ? ` (${t.emirate})` : ""}
                </option>
              ))}
          </select>
        </Field>
        <Field label="Sales rep">
          <select className={inputCls} name="rep_id" defaultValue={e?.rep_id ?? ""}>
            <option value="">—</option>
            {staff.map((s) => (
              <option key={s.id} value={s.id}>
                {s.full_name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Delivery">
          <select className={inputCls} name="delivery_mode" defaultValue={e?.delivery_mode ?? ""}>
            <option value="">—</option>
            {DELIVERY_MODES.map((m) => (
              <option key={m} value={m}>
                {DELIVERY_LABEL[m]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Status">
          <select className={inputCls} name="status" defaultValue={e?.status ?? "active"}>
            {ENROLMENT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {ENROLMENT_LABEL[s]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Start date">
          <input className={inputCls} type="date" name="start_date" defaultValue={e?.start_date ?? ""} />
        </Field>
        <Field label="Number of classes">
          <input className={inputCls} type="number" min="0" step="1" name="classes" value={classes} onChange={(ev) => setClasses(ev.target.value)} />
        </Field>
        <Field label="Agreed price (AED)">
          <input {...money} name="agreed_fee" value={price} onChange={(ev) => setPrice(ev.target.value)} />
        </Field>
        <Field label="Teacher pay for the course (AED)" hint={suggestedPay !== null ? `From the rates: ${n} x ${aed(rate)} (step ${step}) = ${aed(suggestedPay)}` : undefined}>
          <input {...money} name="teacher_due" value={teacherPay} onChange={(ev) => setTeacherPay(ev.target.value)} placeholder={suggestedPay !== null ? String(suggestedPay) : ""} />
        </Field>
        <Field label="Commission for the course (AED)">
          <input {...money} name="commission_due" defaultValue={e?.commission_due ?? ""} />
        </Field>
        <Field label="Next payment date">
          <input className={inputCls} type="date" name="next_payment_date" defaultValue={e?.next_payment_date ?? ""} />
        </Field>
      </Grid>
      {asNew && asRenewal ? (
        <div className="flex flex-wrap items-center gap-2 rounded-[8px] bg-seedrix-darkest/[0.04] px-3 py-2 text-sm">
          New client: <KeptPill pct={asNew.kept} /> Renewal: <KeptPill pct={asRenewal.kept} />
          <span className="text-seedrix-black/60">after the teacher and commission{vatRate ? " and VAT" : ""}</span>
        </div>
      ) : Number(price) && suggestedPay !== null && rule ? (
        <div className="rounded-[8px] border border-red-200 bg-red-50 px-3 py-2 text-sm font-bold text-red-800">Teacher pay is more than the price.</div>
      ) : null}
      <Field label="Schedule">
        <input className={inputCls} name="schedule" defaultValue={e?.schedule ?? ""} />
      </Field>
      <Field label="Notes">
        <textarea className={textareaCls} name="notes" defaultValue={e?.notes ?? ""} />
      </Field>
    </>
  );
}
