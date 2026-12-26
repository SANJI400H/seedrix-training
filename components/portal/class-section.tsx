import { changeClassLink, confirmClasses, planClasses } from "@/app/admin/actions/classes";
import { saveClass } from "@/app/admin/actions/enrolments";
import { ActionForm, FieldError } from "@/components/portal/action-form";
import { CopyLink } from "@/components/portal/copy-link";
import { Card, Field, Grid, Money, Pill, SectionTitle, inputCls } from "@/components/portal/ui";
import { waLink } from "@/components/portal/bits";
import { classUsage } from "@/lib/ledger/classes";
import { fmtDate, fmtDateTime, todayDubai } from "@/lib/ledger/dates";
import { CLASS_CHOICES, CLASS_LABEL, DELIVERY_LABEL, DELIVERY_MODES, type ClassLink, type ClassLog, type Enrolment, type Role } from "@/lib/portal/types";

export const CLASS_TONE = { planned: "info", done: "warn", confirmed: "good", disputed: "bad", client_cancelled: "muted", teacher_cancelled: "muted", no_show: "muted" } as const;
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function ClassFields({ c, role, mode }: { c?: ClassLog; role: Role; mode?: Enrolment["delivery_mode"] }) {
  const answered = c?.status === "confirmed" || c?.status === "disputed";
  return (
    <Grid cols={4}>
      <Field label="Date">
        <input className={inputCls} type="date" name="held_on" required defaultValue={c?.held_on ?? todayDubai()} />
        <FieldError name="held_on" />
      </Field>
      <Field label="Class number">
        <input className={inputCls} type="number" min="1" name="class_no" defaultValue={c?.class_no ?? ""} />
      </Field>
      <Field label="Length (minutes)">
        <input className={inputCls} type="number" min="1" name="minutes" defaultValue={c?.minutes ?? 60} />
      </Field>
      <Field label="Where">
        <select className={inputCls} name="delivery_mode" defaultValue={c?.delivery_mode ?? mode ?? ""}>
          <option value="">Not set</option>
          {DELIVERY_MODES.map((m) => (
            <option key={m} value={m}>
              {DELIVERY_LABEL[m]}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Status">
        {answered && role !== "owner" ? (
          <span className="flex h-11 items-center md:h-10">
            <Pill tone={CLASS_TONE[c.status]}>{CLASS_LABEL[c.status]}</Pill>
          </span>
        ) : (
          <select className={inputCls} name="status" defaultValue={c?.status ?? "done"}>
            {answered ? <option value={c.status}>{CLASS_LABEL[c.status]}</option> : null}
            {CLASS_CHOICES.map((s) => (
              <option key={s} value={s}>
                {CLASS_LABEL[s]}
              </option>
            ))}
          </select>
        )}
      </Field>
      <Field label="Students present">
        <input className={inputCls} type="number" min="0" name="students_present" defaultValue={c?.students_present ?? ""} />
      </Field>
      {role === "owner" ? (
        <Field label="Teacher pay (AED)" hint="Leave empty to use the rates.">
          <input className={inputCls} type="number" min="0" step="0.01" name="teacher_pay" defaultValue={c?.teacher_pay ?? ""} />
        </Field>
      ) : null}
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="teacher_confirmed" defaultChecked={c?.teacher_confirmed} className="h-4 w-4" /> Teacher confirmed
      </label>
      <Field label="Notes (staff only)" className="sm:col-span-2">
        <input className={inputCls} name="notes" defaultValue={c?.notes ?? ""} />
      </Field>
    </Grid>
  );
}

/** The class log of one course: planning, the parent's link, the owner's confirmation and every class. */
export function ClassSection({ e, classes, link, url, role, phone, message }: { e: Enrolment; classes: ClassLog[]; link: ClassLink | null; url: string | null; role: Role; phone: string | null; message: string }) {
  const u = classUsage(classes, e.classes);
  const waiting = classes.filter((c) => c.status === "done" || c.status === "disputed");
  const manager = role !== "sales";
  const wa = waLink(phone);
  return (
    <section className="flex flex-col gap-2">
      <SectionTitle>Classes</SectionTitle>
      <div className="flex flex-wrap gap-2 text-sm">
        <Pill tone={u.left !== null && u.left < 0 ? "bad" : "good"}>
          {u.used} used{e.classes ? ` of ${e.classes}` : ""}
        </Pill>
        {u.left !== null ? <Pill tone={u.left <= 3 ? "warn" : "muted"}>{u.left < 0 ? `${-u.left} over the package` : `${u.left} left`}</Pill> : <Pill tone="warn">No number of classes set</Pill>}
        {u.planned ? <Pill tone="info">{u.planned} planned</Pill> : null}
        {u.waiting ? <Pill tone="warn">{u.waiting} waiting for the parent</Pill> : null}
        {u.disputed ? <Pill tone="bad">{u.disputed} disputed</Pill> : null}
      </div>
      <div className="grid gap-2 lg:grid-cols-2">
        <Card>
          <b className="text-sm">Parent&apos;s link</b>
          <p className="mb-2 mt-1 text-sm text-seedrix-black/60">
            The parent sees the dates, length and status of these classes, and confirms or disputes each one. No names and no prices.
          </p>
          {link && url ? (
            <div className="mb-3 flex flex-col gap-2">
              <CopyLink url={url} />
              <div className="flex flex-wrap items-center gap-3 text-sm">
                {wa ? (
                  <a className="font-bold text-seedrix-green underline" href={`${wa}?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer">
                    Open WhatsApp with the message
                  </a>
                ) : (
                  <span className="text-seedrix-black/60">No phone number saved for this client.</span>
                )}
                <span className="text-seedrix-black/60">Works until {fmtDateTime(link.expires_at)}</span>
              </div>
            </div>
          ) : null}
          <ActionForm action={changeClassLink.bind(null, e.id, "en")} submitLabel={link ? "Make a new link" : "Make a link"} submitVariant="outline">
            <Field label="Language">
              <select className={inputCls} name="locale" defaultValue={link?.locale ?? "en"}>
                <option value="en">English</option>
                <option value="ar">Arabic</option>
              </select>
            </Field>
          </ActionForm>
          {link ? (
            <details className="mt-2">
              <summary className="cursor-pointer text-sm font-bold text-red-700">Stop this link</summary>
              <ActionForm action={changeClassLink.bind(null, e.id, null)} submitLabel="Stop the link" submitVariant="outline">
                <span />
              </ActionForm>
            </details>
          ) : null}
        </Card>
        <Card className="flex flex-col gap-3">
          <details open={!classes.length}>
            <summary className="cursor-pointer text-sm font-bold text-seedrix-darkest">Plan classes</summary>
            <div className="mt-3">
              <ActionForm action={planClasses.bind(null, e.id)} submitLabel="Plan classes">
                <Grid cols={3}>
                  <Field label="From">
                    <input className={inputCls} type="date" name="from" required defaultValue={e.start_date && e.start_date > todayDubai() ? e.start_date : todayDubai()} />
                  </Field>
                  <Field label="How many">
                    <input className={inputCls} type="number" min="1" max="60" name="count" required defaultValue={Math.max(1, Math.min(60, (u.left ?? 12) - u.planned))} />
                  </Field>
                  <Field label="Minutes each">
                    <input className={inputCls} type="number" min="15" max="480" name="minutes" required defaultValue={60} />
                  </Field>
                </Grid>
                <fieldset className="flex flex-wrap gap-3 text-sm">
                  <legend className="mb-1 text-sm">On these days</legend>
                  {DAYS.map((d, i) => (
                    <label key={d} className="flex min-h-8 items-center gap-1.5">
                      <input type="checkbox" name="weekday" value={i} className="h-4 w-4" /> {d}
                    </label>
                  ))}
                </fieldset>
              </ActionForm>
            </div>
          </details>
          <details>
            <summary className="cursor-pointer text-sm font-bold text-seedrix-darkest">Log one class</summary>
            <div className="mt-3">
              <ActionForm action={saveClass.bind(null, e.id, null)} submitLabel="Save class" resetOnSuccess>
                <ClassFields role={role} mode={e.delivery_mode} />
              </ActionForm>
            </div>
          </details>
          {role === "owner" && waiting.length ? (
            <details>
              <summary className="cursor-pointer text-sm font-bold text-seedrix-darkest">Confirm classes yourself ({waiting.length})</summary>
              <div className="mt-3">
                <ActionForm action={confirmClasses.bind(null, e.id)} submitLabel="Confirm chosen classes">
                  <div className="grid gap-1 sm:grid-cols-2">
                    {waiting.map((c) => (
                      <label key={c.id} className="flex min-h-8 items-center gap-2 text-sm">
                        <input type="checkbox" name="class_ids" value={c.id} className="h-4 w-4" />
                        {fmtDate(c.held_on)}
                        {c.status === "disputed" ? <Pill tone="bad">Disputed</Pill> : null}
                      </label>
                    ))}
                  </div>
                  <Field label="How you know it took place">
                    <input className={inputCls} name="note" required maxLength={1000} placeholder="Spoke to the mother on the phone" />
                  </Field>
                </ActionForm>
              </div>
            </details>
          ) : null}
        </Card>
      </div>
      {classes.map((c) => (
        <Card key={c.id} className="p-3">
          <details>
            <summary className="flex cursor-pointer flex-wrap items-center gap-2 text-sm">
              <b>{fmtDate(c.held_on)}</b>
              {c.class_no ? <span>Class {c.class_no}</span> : null}
              {c.minutes ? <span>{c.minutes} min</span> : null}
              {c.delivery_mode ? <span>{DELIVERY_LABEL[c.delivery_mode]}</span> : null}
              <Pill tone={CLASS_TONE[c.status]}>{CLASS_LABEL[c.status]}</Pill>
              {manager && c.teacher_pay !== null ? (
                <span className="text-seedrix-black/60">
                  Teacher <Money value={c.teacher_pay} />
                </span>
              ) : null}
              {c.payout_id ? <Pill tone="muted">Teacher paid</Pill> : null}
              {c.parent_note ? <span className="text-red-800">Parent: {c.parent_note}</span> : null}
            </summary>
            <div className="mt-3">
              {c.status === "confirmed" ? (
                <p className="mb-2 text-sm text-seedrix-black/60">
                  Confirmed by the {c.confirmed_by ?? "client"} {fmtDateTime(c.confirmed_at ?? null)}
                  {c.confirm_note ? `: ${c.confirm_note}` : ""}
                </p>
              ) : null}
              <ActionForm action={saveClass.bind(null, e.id, c.id)} submitLabel="Save changes">
                <ClassFields c={c} role={role} />
              </ActionForm>
            </div>
          </details>
        </Card>
      ))}
    </section>
  );
}
