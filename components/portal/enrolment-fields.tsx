import { Field, Grid, inputCls, textareaCls } from "@/components/portal/ui";
import {
  DELIVERY_LABEL, DELIVERY_MODES, ENROLMENT_LABEL, ENROLMENT_STATUSES,
  type Enrolment, type Staff, type Student, type TeacherPublic,
} from "@/lib/portal/types";

export function EnrolmentFields({
  e, students, teachers, staff, defaultStudentId,
}: {
  e?: Enrolment;
  students: Student[];
  teachers: TeacherPublic[];
  staff: Staff[];
  defaultStudentId?: string;
}) {
  const money = { className: inputCls, type: "number", step: "0.01", min: "0", inputMode: "decimal" } as const;
  return (
    <>
      <Grid>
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
          <select className={inputCls} name="teacher_id" defaultValue={e?.teacher_id ?? ""}>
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
          <input className={inputCls} type="number" min="0" step="1" name="classes" defaultValue={e?.classes ?? ""} />
        </Field>
        <Field label="Agreed price (AED)">
          <input {...money} name="agreed_fee" defaultValue={e?.agreed_fee ?? ""} />
        </Field>
        <Field label="Teacher pay for the course (AED)">
          <input {...money} name="teacher_due" defaultValue={e?.teacher_due ?? ""} />
        </Field>
        <Field label="Commission for the course (AED)">
          <input {...money} name="commission_due" defaultValue={e?.commission_due ?? ""} />
        </Field>
        <Field label="Next payment date">
          <input className={inputCls} type="date" name="next_payment_date" defaultValue={e?.next_payment_date ?? ""} />
        </Field>
      </Grid>
      <Field label="Schedule">
        <input className={inputCls} name="schedule" defaultValue={e?.schedule ?? ""} />
      </Field>
      <Field label="Notes">
        <textarea className={textareaCls} name="notes" defaultValue={e?.notes ?? ""} />
      </Field>
    </>
  );
}
