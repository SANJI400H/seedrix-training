import Link from "next/link";
import { createOnboardingForm } from "@/app/admin/actions/onboarding-forms";
import { ActionForm } from "@/components/portal/action-form";
import { Card, Empty, Field, Grid, PageHeader, Pill, SectionTitle, Table, Td, Th, inputCls } from "@/components/portal/ui";
import { fmtDate, fmtDateTime } from "@/lib/ledger/dates";
import { FORM_STATUS, formState, type OnboardingFormRow } from "@/lib/onboarding/status";
import { isManager, requireStaff } from "@/lib/portal/auth";
import { fetchAll, loadStaff } from "@/lib/portal/data";
import type { Lead } from "@/lib/portal/types";

export const metadata = { title: "Onboarding" };
export const dynamic = "force-dynamic";

export default async function OnboardingFormsPage({ searchParams }: { searchParams: Promise<{ lead?: string }> }) {
  const { supabase, me } = await requireStaff();
  const manager = isManager(me.role);
  const { lead: leadId } = await searchParams;
  const [forms, staff, { data: leadRow }] = await Promise.all([
    fetchAll<OnboardingFormRow>(supabase, "onboarding_forms", {
      select: "id, kind, recipient, status, expires_at, submitted_at, created_at, rep_id",
      order: "created_at",
    }),
    loadStaff(supabase),
    leadId && /^[0-9a-f-]{36}$/.test(leadId) ? supabase.from("leads").select("*").eq("id", leadId).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const lead = leadRow as Lead | null;
  const rows = [...forms].sort((a, b) => Number(b.status === "submitted") - Number(a.status === "submitted"));
  const waiting = forms.filter((f) => f.status === "submitted").length;
  return (
    <>
      <PageHeader title="Onboarding" sub={waiting ? `${waiting} form(s) waiting for review` : "Send a form, review the answers, then accept to create the profile."} />
      <Card>
        <details open={!!lead || !forms.length}>
          <summary className="cursor-pointer text-base font-bold text-seedrix-darkest">Create a form link</summary>
          <div className="mt-3">
            <ActionForm action={createOnboardingForm} submitLabel="Create link">
              {lead ? <input type="hidden" name="lead_id" value={lead.id} /> : null}
              <Grid>
                <Field label="Form for">
                  <select className={inputCls} name="kind" defaultValue="client">
                    <option value="client">Client (parent or adult learner)</option>
                    {manager && !lead ? <option value="teacher">Teacher</option> : null}
                  </select>
                </Field>
                <Field label="Language">
                  <select className={inputCls} name="locale" defaultValue="ar">
                    <option value="ar">Arabic</option>
                    <option value="en">English</option>
                  </select>
                </Field>
                <Field label="Their name">
                  <input className={inputCls} name="recipient" required defaultValue={lead?.name ?? ""} />
                </Field>
                <Field label="Phone (WhatsApp)">
                  <input className={inputCls} name="phone" inputMode="tel" defaultValue={lead?.phone ?? ""} />
                </Field>
                <Field label="Email">
                  <input className={inputCls} name="email" type="email" defaultValue={lead?.email ?? ""} />
                </Field>
                {manager ? (
                  <Field label="Sales rep (clients only)">
                    <select className={inputCls} name="rep_id" defaultValue={lead?.assigned_rep_id ?? ""}>
                      <option value="">—</option>
                      {staff.filter((s) => s.active).map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.full_name}
                        </option>
                      ))}
                    </select>
                  </Field>
                ) : null}
              </Grid>
            </ActionForm>
          </div>
        </details>
      </Card>
      <SectionTitle>Forms</SectionTitle>
      <Table>
        <thead>
          <tr>
            <Th>Name</Th>
            <Th>Form</Th>
            <Th>Status</Th>
            <Th>Received</Th>
            <Th>Created</Th>
          </tr>
        </thead>
        <tbody>
          {rows.map((f) => {
            const s = FORM_STATUS[formState(f)];
            return (
              <tr key={f.id}>
                <Td>
                  <Link href={`/admin/onboarding/${f.id}`} className="font-bold hover:underline">
                    {f.recipient}
                  </Link>
                </Td>
                <Td>{f.kind === "client" ? "Client" : "Teacher"}</Td>
                <Td>
                  <Pill tone={s.tone}>{s.label}</Pill>
                </Td>
                <Td>{f.submitted_at ? fmtDateTime(f.submitted_at) : "—"}</Td>
                <Td>{fmtDate(f.created_at.slice(0, 10))}</Td>
              </tr>
            );
          })}
          {!rows.length ? (
            <tr>
              <Td colSpan={5}>
                <Empty title="No forms yet">Create a link above and send it to a client or teacher.</Empty>
              </Td>
            </tr>
          ) : null}
        </tbody>
      </Table>
    </>
  );
}
