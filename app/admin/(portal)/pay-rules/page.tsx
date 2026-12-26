import { Fragment } from "react";
import { addPayRule, addTeacherRates, savePrice } from "@/app/admin/actions/pay-rules";
import { ActionForm, FieldError } from "@/components/portal/action-form";
import { KeptPill } from "@/components/portal/bits";
import { Card, Field, Grid, Money, Notice, PageHeader, Pill, SectionTitle, Table, Td, Th, inputCls } from "@/components/portal/ui";
import { fmtDate, todayDubai } from "@/lib/ledger/dates";
import { aed } from "@/lib/ledger/money";
import { CLASS_TYPES, CLASS_TYPE_LABEL, LOW_SHARE_PCT, STEPS, STEP_LABEL, packageShare, rateOn, ruleOn, type ClassType } from "@/lib/ledger/pay-rules";
import { requireManager } from "@/lib/portal/auth";
import { loadPayRules, loadPriceList, loadSettings, loadStaff, loadTeacherRates, loadTeacherSteps, loadTeachers, staffByUser } from "@/lib/portal/data";

export const metadata = { title: "Pay rules" };
export const dynamic = "force-dynamic";

export default async function PayRulesPage() {
  const { supabase, me } = await requireManager();
  const owner = me.role === "owner";
  const today = todayDubai();
  const [rules, rates, prices, settings, teachers, steps, staff] = await Promise.all([
    loadPayRules(supabase),
    loadTeacherRates(supabase),
    loadPriceList(supabase),
    loadSettings(supabase),
    loadTeachers(supabase),
    loadTeacherSteps(supabase, today),
    loadStaff(supabase),
  ]);
  const now = ruleOn(rules, today);
  const rate = (t: ClassType, s: number) => rateOn(rates, t, s, today);
  const who = staffByUser(staff);
  const vatRate = settings.vat_enabled && settings.trn ? settings.vat_rate : 0;
  const teacherName = new Map(teachers.map((t) => [t.id, t.name]));
  const planned = rates.filter((r) => r.starts_on > today);

  return (
    <>
      <PageHeader
        title="Pay rules"
        sub={owner ? "Commission, teacher pay and prices. Changes start on the date you choose and never change payments already saved." : "Read only. The owner changes these."}
      />

      <Card>
        <SectionTitle className="mb-1">Sales commission</SectionTitle>
        {now ? (
          <p className="text-sm">
            Now: <b>{now.new_pct}%</b> for a new client and <b>{now.renewal_pct}%</b> for a renewal, of what is left after VAT, the teacher and the payment fee.
            {now.card_fee_pct || now.card_fee_fixed ? ` Card fee estimate: ${now.card_fee_pct}% plus AED ${aed(now.card_fee_fixed)}.` : " No card fee estimate is set."}
          </p>
        ) : (
          <p className="text-sm">No rule has started yet. The old {settings.sales_pct}% applies.</p>
        )}
        {owner ? (
          <details className="mt-3">
            <summary className="cursor-pointer text-sm font-bold text-seedrix-green">Change from a date</summary>
            <div className="mt-3">
              <ActionForm action={addPayRule} submitLabel="Save rule">
                <Grid cols={3}>
                  <Field label="Starts on">
                    <input className={inputCls} type="date" name="starts_on" required defaultValue={today} />
                  </Field>
                  <Field label="New client %">
                    <input className={inputCls} type="number" name="new_pct" min="0" max="100" step="0.01" required defaultValue={now?.new_pct ?? 30} />
                    <FieldError name="new_pct" />
                  </Field>
                  <Field label="Renewal %">
                    <input className={inputCls} type="number" name="renewal_pct" min="0" max="100" step="0.01" required defaultValue={now?.renewal_pct ?? 10} />
                    <FieldError name="renewal_pct" />
                  </Field>
                  <Field label="Card fee estimate %" hint="Used until the real fee is entered on the payment.">
                    <input className={inputCls} type="number" name="card_fee_pct" min="0" max="100" step="0.01" defaultValue={now?.card_fee_pct ?? 0} />
                  </Field>
                  <Field label="Card fee estimate, fixed (AED)">
                    <input className={inputCls} type="number" name="card_fee_fixed" min="0" step="0.01" defaultValue={now?.card_fee_fixed ?? 0} />
                  </Field>
                </Grid>
              </ActionForm>
            </div>
          </details>
        ) : null}
        <div className="mt-3">
          <Table>
            <thead>
              <tr>
                <Th>From</Th>
                <Th num>New</Th>
                <Th num>Renewal</Th>
                <Th num>Card fee</Th>
                <Th>Saved by</Th>
              </tr>
            </thead>
            <tbody>
              {rules.map((r) => (
                <tr key={r.id}>
                  <Td>
                    {fmtDate(r.starts_on)} {r.id === now?.id ? <Pill tone="good">Now</Pill> : r.starts_on > today ? <Pill tone="info">Planned</Pill> : null}
                  </Td>
                  <Td num>{r.new_pct}%</Td>
                  <Td num>{r.renewal_pct}%</Td>
                  <Td num>
                    {r.card_fee_pct}% + {aed(r.card_fee_fixed)}
                  </Td>
                  <Td>{(r.created_by && who.get(r.created_by)) || "Set up"}</Td>
                </tr>
              ))}
              <tr>
                <Td>Before that</Td>
                <Td num>{settings.sales_pct}%</Td>
                <Td num>{settings.sales_pct}%</Td>
                <Td num>none</Td>
                <Td>Old rule</Td>
              </tr>
            </tbody>
          </Table>
        </div>
      </Card>

      <Card>
        <SectionTitle className="mb-1">Teacher pay for one class (AED)</SectionTitle>
        <p className="mb-3 text-sm text-seedrix-black/60">A teacher&apos;s step is the number of paying students they had on the first day of the month. Where a rate is empty, the teacher&apos;s own rate is used.</p>
        <fieldset disabled={!owner} className="contents">
          <ActionForm action={addTeacherRates} submitLabel="Save rates" className={owner ? "" : "[&_button]:hidden"}>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] text-sm">
                <thead>
                  <tr>
                    <th className="p-1 text-start">Class</th>
                    {STEPS.map((s) => (
                      <th key={s} className="p-1 text-start text-xs">
                        Step {s}
                        <span className="block font-normal text-seedrix-black/60">{STEP_LABEL[s]}</span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {CLASS_TYPES.map((t) => (
                    <tr key={t}>
                      <td className="p-1 font-bold">{CLASS_TYPE_LABEL[t]}</td>
                      {STEPS.map((s) => (
                        <td key={s} className="p-1">
                          <input type="hidden" name={`was_${t}_${s}`} value={rate(t, s) ?? ""} />
                          <input className={inputCls} type="number" min="0" step="0.01" aria-label={`${CLASS_TYPE_LABEL[t]}, step ${s}`} name={`${t}_${s}`} defaultValue={rate(t, s) ?? ""} />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {owner ? (
              <Field label="Changes start on">
                <input className={`${inputCls} max-w-52`} type="date" name="starts_on" required defaultValue={today} />
              </Field>
            ) : null}
          </ActionForm>
        </fieldset>
        {planned.length ? (
          <Notice tone="info">
            Planned: {planned.map((r) => `${CLASS_TYPE_LABEL[r.class_type]} step ${r.step}, AED ${aed(r.rate_aed)} from ${fmtDate(r.starts_on)}`).join("; ")}.
          </Notice>
        ) : null}
        <details className="mt-3">
          <summary className="cursor-pointer text-sm font-bold text-seedrix-green">Teachers&apos; steps this month</summary>
          <ul className="mt-2 grid gap-1 text-sm sm:grid-cols-2">
            {steps
              .map((s) => ({ ...s, name: teacherName.get(s.teacher_id) ?? "?" }))
              .sort((a, b) => b.students - a.students || a.name.localeCompare(b.name))
              .map((s) => (
                <li key={s.teacher_id}>
                  {s.name}: step {s.step}, {s.students} paying student(s)
                </li>
              ))}
          </ul>
        </details>
      </Card>

      <section className="flex flex-col gap-2">
        <SectionTitle>Packages and what Seedrix keeps</SectionTitle>
        <p className="text-sm text-seedrix-black/60">
          After the teacher, commission{vatRate ? `, ${vatRate}% VAT` : ""} and the card fee estimate, as a part of the price{vatRate ? " before VAT" : ""}. A warning shows below {LOW_SHARE_PCT}%.
        </p>
        {!vatRate ? <Notice tone="info">VAT is off, so these figures do not take VAT out. Once VAT is on, Seedrix keeps less.</Notice> : null}
        {prices.map((p) => (
          <Card key={p.id} className="p-3">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <b>{p.name}</b>
              <span>
                AED <Money value={p.price_aed} />
                {p.classes ? ` for ${p.classes} classes` : ""}
              </span>
              {!p.confirmed ? <Pill tone="warn">Waiting for the owner to confirm</Pill> : null}
              {!p.on_sale ? <Pill tone="muted">Not for sale</Pill> : null}
            </div>
            {p.classes && now && STEPS.every((s) => rate(p.class_type, s) === null) ? (
              <p className="mt-2 text-sm text-seedrix-black/60">Set the teacher pay above to see what Seedrix keeps.</p>
            ) : p.classes && now ? (
              <div className="mt-2 grid grid-cols-[auto_repeat(3,minmax(0,1fr))] items-center gap-x-2 gap-y-1 text-sm sm:gap-x-3 [&_span]:whitespace-normal">
                <span />
                {STEPS.map((s) => (
                  <span key={s} className="text-xs text-seedrix-black/60">
                    Step {s}
                  </span>
                ))}
                {(["new", "renewal"] as const).map((sale) => (
                  <Fragment key={sale}>
                    <span>{sale === "new" ? "New client" : "Renewal"}</span>
                    {STEPS.map((s) => {
                      const r = rate(p.class_type, s);
                      if (r === null) return <span key={s}>Not set</span>;
                      const share = packageShare({ price: p.price_aed, classes: p.classes as number, rate: r, pct: sale === "new" ? now.new_pct : now.renewal_pct, vatRate, feePct: now.card_fee_pct, feeFixed: now.card_fee_fixed });
                      return <span key={s}>{share ? <KeptPill pct={share.kept} /> : <Pill tone="bad">Loss</Pill>}</span>;
                    })}
                  </Fragment>
                ))}
              </div>
            ) : null}
            {owner ? (
              <details className="mt-2">
                <summary className="cursor-pointer text-xs font-bold text-seedrix-green">Change or confirm</summary>
                <div className="mt-2">
                  <ActionForm action={savePrice.bind(null, p.id)} submitLabel="Save price" submitVariant="outline">
                    <Grid cols={3}>
                      <Field label="Price (AED, VAT included)">
                        <input className={inputCls} type="number" name="price_aed" min="0.01" step="0.01" required defaultValue={p.price_aed} />
                      </Field>
                      <Field label="Confirmed by the owner">
                        <select className={inputCls} name="confirmed" defaultValue={String(p.confirmed)}>
                          <option value="false">Not yet</option>
                          <option value="true">Yes, use this price</option>
                        </select>
                      </Field>
                      <Field label="For sale">
                        <select className={inputCls} name="on_sale" defaultValue={String(p.on_sale)}>
                          <option value="true">Yes</option>
                          <option value="false">No</option>
                        </select>
                      </Field>
                    </Grid>
                  </ActionForm>
                </div>
              </details>
            ) : null}
          </Card>
        ))}
      </section>
    </>
  );
}
